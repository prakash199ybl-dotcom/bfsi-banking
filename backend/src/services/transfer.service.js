const models = require('../models');
const { ApiError } = require('../middleware/errorHandler');
const { env } = require('../config/env');
const { redis } = require('../config/redis');
const logger = require('../utils/logger');
const otpService = require('./otp.service');
const { demoOtpCode } = require('./demoMode');
const fraudService = require('./fraud.service');
const beneficiaryService = require('./beneficiary.service');
const notificationService = require('./notification.service');
const amlService = require('./aml.service');
const { sendMail } = require('./mailer');
const { emitToUser } = require('../sockets/emitter');

const { sequelize, Account, Transaction, User } = models;

const PENDING_TTL = env.otpTtlSeconds;
const pendingKey = (userId) => `transfer_pending:${userId}`;

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

function mapTransferTx(tx) {
  return {
    id: tx.id,
    type: tx.type,
    amount: Number(tx.amount),
    category: tx.category,
    description: tx.description,
    status: tx.status,
    created_at: tx.createdAt,
  };
}

function maskEmail(email) {
  const [name, domain] = String(email).split('@');
  if (!domain) return email;
  const visible = name.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(name.length - 2, 1))}@${domain}`;
}

async function resolveFromAccount(userId, accountId) {
  if (accountId) {
    const account = await Account.findOne({ where: { id: accountId, user_id: userId } });
    if (!account) throw new ApiError(404, 'Source account not found');
    return account;
  }
  const account = await Account.findOne({ where: { user_id: userId }, order: [['createdAt', 'ASC']] });
  if (!account) throw new ApiError(404, 'No account found for this user');
  return account;
}

async function resolveRecipient(userId, payload) {
  if (payload.beneficiary_id) {
    const beneficiary = await beneficiaryService.getOwned(userId, payload.beneficiary_id);
    const isNew = Date.now() - new Date(beneficiary.createdAt).getTime() < 24 * 3600 * 1000;
    return { beneficiary, accountNumber: beneficiary.account_number, name: beneficiary.nickname || beneficiary.name, isNew };
  }
  const { beneficiary, created } = await beneficiaryService.findOrCreateForTransfer(userId, {
    accountNumber: payload.to_account_number,
    name: payload.to_name,
  });
  return { beneficiary, accountNumber: beneficiary.account_number, name: payload.to_name || beneficiary.name, isNew: created };
}

async function executeTransfer(userId, pending) {
  const user = await User.findByPk(userId);
  const senderName = user ? user.name : 'A customer';
  const amount = round2(pending.amount);

  const { debitTx, creditTx, fromBalance, recipientBalance, recipientAccount, recipientUserId } =
    await sequelize.transaction(async (t) => {
      const from = await Account.findByPk(pending.fromAccountId, { transaction: t, lock: t.LOCK.UPDATE });
      if (!from) throw new ApiError(404, 'Source account not found');

      const fromBalanceNow = round2(from.balance);
      if (fromBalanceNow < amount) throw new ApiError(422, 'Insufficient balance');

      const recipient = await Account.findOne({
        where: { account_number: pending.toAccountNumber },
        transaction: t,
        lock: t.LOCK.UPDATE,
      });
      if (recipient && recipient.id === from.id) throw new ApiError(400, 'You cannot transfer to the same account');

      from.balance = round2(fromBalanceNow - amount);
      await from.save({ transaction: t });

      const debit = await Transaction.create(
        {
          account_id: from.id,
          type: 'debit',
          amount,
          category: 'Transfer',
          description: `Transfer to ${pending.toName}`,
          beneficiary_id: pending.beneficiaryId,
          status: 'success',
        },
        { transaction: t }
      );

      let credit = null;
      let recipientBalance = null;
      if (recipient) {
        const recipientBalanceNow = round2(recipient.balance);
        recipient.balance = round2(recipientBalanceNow + amount);
        await recipient.save({ transaction: t });

        credit = await Transaction.create(
          {
            account_id: recipient.id,
            type: 'credit',
            amount,
            category: 'Transfer',
            description: `Transfer from ${senderName}`,
            beneficiary_id: null,
            status: 'success',
          },
          { transaction: t }
        );
        recipientBalance = recipient.balance;
      }

      return {
        debitTx: debit,
        creditTx: credit,
        fromBalance: from.balance,
        recipientBalance,
        recipientAccount: recipient,
        recipientUserId: recipient ? recipient.user_id : null,
      };
    });

  emitToUser(userId, 'transaction:new', { transaction: mapTransferTx(debitTx), balance: fromBalance });
  if (creditTx && recipientUserId) {
    emitToUser(recipientUserId, 'transaction:new', { transaction: mapTransferTx(creditTx), balance: recipientBalance });
  }

  const amountLabel = amount.toLocaleString('en-IN');
  await notificationService.push({
    userId,
    type: 'transfer',
    title: 'Transfer successful',
    body: `₹${amountLabel} sent to ${pending.toName}.`,
    metadata: { transaction_id: debitTx.id, amount, direction: 'debit' },
  });
  if (recipientUserId) {
    await notificationService.push({
      userId: recipientUserId,
      type: 'transfer',
      title: 'Money received',
      body: `₹${amountLabel} received from ${senderName}.`,
      metadata: { transaction_id: creditTx.id, amount, direction: 'credit' },
    });
  }

  logger.info(`Transfer ${amount} from ${userId} to ${pending.toAccountNumber} (${recipientAccount ? 'internal' : 'external'})`);

  try {
    await amlService.evaluate({ userId, transaction: debitTx });
  } catch (err) {
    logger.warn(`AML evaluation failed: ${err.message}`);
  }

  return {
    status: 'success',
    transaction: mapTransferTx(debitTx),
    balance: fromBalance,
    recipient: {
      name: pending.toName,
      account_number: pending.toAccountNumber,
      internal: Boolean(recipientAccount),
    },
  };
}

async function initiate(userId, payload, ctx = {}) {
  const user = await User.findByPk(userId);
  if (!user) throw new ApiError(404, 'User not found');

  const from = await resolveFromAccount(userId, payload.from_account_id);
  const amount = round2(payload.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new ApiError(400, 'Amount must be greater than zero');

  const { beneficiary, accountNumber, name, isNew } = await resolveRecipient(userId, payload);
  if (accountNumber === from.account_number) throw new ApiError(400, 'You cannot transfer to the same account');

  if (round2(from.balance) < amount) throw new ApiError(422, 'Insufficient balance');

  if (user.kyc_status !== 'verified' && amount > env.kyc.unverifiedTransferLimit) {
    throw new ApiError(
      403,
      `Your KYC is not verified. Transfers are limited to ₹${env.kyc.unverifiedTransferLimit.toLocaleString('en-IN')} until verification.`
    );
  }

  const risk = await fraudService.assess({
    accountId: from.id,
    amount,
    beneficiary,
    isNewBeneficiary: isNew,
  });

  const pending = {
    fromAccountId: from.id,
    toAccountNumber: accountNumber,
    toName: name,
    beneficiaryId: beneficiary.id,
    amount,
    note: payload.note || null,
    risk,
    createdAt: new Date().toISOString(),
  };

  if (risk.level === fraudService.LEVELS.BLOCK) {
    logger.warn(`Fraud block: user=${userId} amount=${amount} score=${risk.score} reasons=${risk.reasons.join('; ')}`);
    emitToUser(userId, 'fraud:blocked', {
      amount,
      to: name,
      risk: { score: risk.score, reasons: risk.reasons },
      createdAt: new Date().toISOString(),
    });
    await notificationService.push({
      userId,
      type: 'fraud',
      title: 'Transfer blocked',
      body: `A transfer of ₹${amount.toLocaleString('en-IN')} to ${name} was blocked by fraud monitoring.`,
      metadata: { amount, score: risk.score, reasons: risk.reasons, to: name },
    });
    throw new ApiError(403, 'This transfer was blocked by fraud monitoring', {
      risk: { score: risk.score, reasons: risk.reasons, level: risk.level },
    });
  }

  if (risk.level === fraudService.LEVELS.CONFIRM) {
    await redis.setex(pendingKey(userId), PENDING_TTL, JSON.stringify(pending));
    const demoCode = demoOtpCode(user);
    const code = demoCode
      ? await otpService.setCode(userId, demoCode, 'transfer')
      : await otpService.issue(userId, 'transfer');
    if (demoCode) {
      logger.info(`Demo confirmation code issued: user=${userId} amount=${amount}`);
    } else {
      await sendMail({
        to: user.email,
        subject: 'Confirm your transfer',
        text: `Hi ${user.name},\n\nA transfer of ₹${amount.toLocaleString('en-IN')} to ${name} needs your confirmation.\n\nYour confirmation code is ${code}. It expires in ${Math.round(PENDING_TTL / 60)} minutes.\n\nIf this wasn't you, do not share this code and contact support.`,
      });
      logger.info(`Transfer challenge issued: user=${userId} amount=${amount} score=${risk.score}`);
    }
    return {
      status: 'otp_required',
      message: demoCode
        ? 'Demo confirmation code is shown on screen.'
        : 'Extra verification required. A confirmation code was sent to your email.',
      email: maskEmail(user.email),
      risk: { score: risk.score, reasons: risk.reasons, level: risk.level },
      expires_in: PENDING_TTL,
      demo_otp: demoCode || null,
    };
  }

  return executeTransfer(userId, pending);
}

async function confirm(userId, code) {
  const raw = await redis.get(pendingKey(userId));
  if (!raw) throw new ApiError(400, 'No pending transfer to confirm. Please start the transfer again.');

  const result = await otpService.verify(userId, code, 'transfer');
  if (!result.ok) {
    const messages = {
      invalid: 'Incorrect confirmation code',
      expired: 'Confirmation code expired. Please start the transfer again.',
      too_many_attempts: 'Too many incorrect attempts. Please start the transfer again.',
    };
    if (result.reason !== 'invalid') await redis.del(pendingKey(userId));
    throw new ApiError(400, messages[result.reason] || 'Could not confirm transfer');
  }

  const pending = JSON.parse(raw);
  await redis.del(pendingKey(userId));
  return executeTransfer(userId, pending);
}

module.exports = { initiate, confirm, execute: executeTransfer, maskEmail, round2 };
