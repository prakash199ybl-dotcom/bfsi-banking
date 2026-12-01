const crypto = require('crypto');
const { Op } = require('sequelize');
const models = require('../models');
const { ApiError } = require('../middleware/errorHandler');
const { env } = require('../config/env');
const logger = require('../utils/logger');
const notificationService = require('./notification.service');
const { emitToUser } = require('../sockets/emitter');

const { sequelize, Split, SplitShare, Transaction, Account, User } = models;

const UUID_PATTERN = /^[0-9a-f-]{36}$/i;
const PUBLIC_TOKEN_PATTERN = /^[0-9a-f]{48}$/i;

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const INCLUDE = [
  { model: User, as: 'Owner', attributes: ['id', 'name', 'email'] },
  { model: SplitShare, as: 'shares' },
  { model: Transaction, attributes: ['id', 'description', 'amount', 'category', 'type', 'createdAt'] },
];

function maskEmail(email) {
  if (!email) return null;
  const [name, domain] = String(email).split('@');
  if (!domain) return email;
  const visible = name.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(name.length - 2, 1))}@${domain}`;
}

function shareLink(token) {
  return `${env.publicAppUrl.replace(/\/$/, '')}/split/${token}`;
}

function mapShare(share, { revealEmail }) {
  return {
    id: share.id,
    user_id: share.user_id,
    contact_name: share.contact_name,
    contact_email: revealEmail ? share.contact_email : maskEmail(share.contact_email),
    amount: Number(share.amount),
    status: share.status,
    is_app_user: Boolean(share.user_id),
    marked_paid_at: share.marked_paid_at,
    settled_at: share.settled_at,
    settlement_transaction_id: share.settlement_transaction_id,
  };
}

function mapTotals(shares) {
  let memberTotal = 0;
  let settled = 0;
  let marked = 0;
  for (const share of shares) {
    const amount = Number(share.amount);
    memberTotal += amount;
    if (share.status === 'settled') settled += amount;
    else if (share.status === 'marked_paid') marked += amount;
  }
  memberTotal = round2(memberTotal);
  settled = round2(settled);
  marked = round2(marked);
  return {
    member_total: memberTotal,
    settled,
    marked,
    pending: round2(memberTotal - settled - marked),
    collected: round2(settled + marked),
  };
}

function mapSplit(split, viewerId) {
  const isOwner = split.owner_user_id === viewerId;
  const shares = (split.shares || [])
    .slice()
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  return {
    id: split.id,
    transaction_id: split.transaction_id,
    title: split.title,
    note: split.note,
    total_amount: Number(split.total_amount),
    owner_share: Number(split.owner_share),
    status: split.status,
    role: isOwner ? 'owner' : 'member',
    public_token: split.public_token,
    share_link: shareLink(split.public_token),
    owner: split.Owner
      ? {
          id: split.Owner.id,
          name: split.Owner.name,
          email: isOwner ? split.Owner.email : maskEmail(split.Owner.email),
        }
      : null,
    transaction: split.Transaction
      ? {
          id: split.Transaction.id,
          description: split.Transaction.description,
          amount: Number(split.Transaction.amount),
          category: split.Transaction.category,
          created_at: split.Transaction.createdAt,
        }
      : null,
    shares: shares.map((share) => mapShare(share, { revealEmail: isOwner })),
    totals: mapTotals(shares),
    created_at: split.createdAt,
    updated_at: split.updatedAt,
  };
}

async function loadSplit(id) {
  if (!UUID_PATTERN.test(String(id))) throw new ApiError(404, 'Split not found');
  const split = await Split.findByPk(id, { include: INCLUDE });
  if (!split) throw new ApiError(404, 'Split not found');
  return split;
}

function emitSplitUpdate(split, action) {
  const recipients = new Set([split.owner_user_id]);
  for (const share of split.shares || []) {
    if (share.user_id) recipients.add(share.user_id);
  }
  for (const userId of recipients) {
    emitToUser(userId, 'split:updated', { split_id: split.id, status: split.status, action });
  }
}

async function create(userId, payload) {
  const owner = await User.findByPk(userId);
  if (!owner) throw new ApiError(404, 'User not found');

  const tx = await Transaction.findOne({
    where: { id: payload.transaction_id },
    include: [{ model: Account, attributes: ['id'], where: { user_id: userId }, required: true }],
  });
  if (!tx) throw new ApiError(404, 'Transaction not found');
  if (tx.type !== 'debit') throw new ApiError(400, 'Only debit transactions can be split');
  if (tx.status !== 'success') throw new ApiError(400, 'Only successful transactions can be split');

  const existing = await Split.findOne({ where: { transaction_id: tx.id } });
  if (existing) throw new ApiError(409, 'This transaction has already been split');

  const includeOwner = payload.include_owner !== false;
  const total = round2(tx.amount);

  const resolved = [];
  const seen = new Set();
  const ownerEmail = String(owner.email).toLowerCase();

  for (const member of payload.members) {
    let user = null;
    if (member.user_id) {
      user = await User.findByPk(member.user_id);
      if (!user) throw new ApiError(404, 'One of the selected members no longer exists');
    } else if (member.email) {
      user = await User.findOne({ where: { email: { [Op.iLike]: String(member.email).trim() } } });
    }

    if (user && user.id === userId) throw new ApiError(400, 'You are already part of this split');
    const email = user ? String(user.email).toLowerCase() : String(member.email || '').trim().toLowerCase();
    if (email && email === ownerEmail) throw new ApiError(400, 'You are already part of this split');

    const dedupeKey = user ? `u:${user.id}` : `e:${email}`;
    if (seen.has(dedupeKey)) throw new ApiError(400, 'The same member was added twice');

    const name = user ? user.name : (member.name ? String(member.name).trim() : '');
    if (!user && !name) throw new ApiError(400, 'Please provide a name for every external member');

    seen.add(dedupeKey);
    resolved.push({
      user,
      contact_name: name,
      contact_email: email || null,
      requested_amount: member.amount,
    });
  }

  const anyCustom = resolved.some((member) => member.requested_amount != null);
  const allCustom = resolved.every((member) => member.requested_amount != null);
  if (anyCustom && !allCustom) throw new ApiError(400, 'Provide an amount for every member, or let the app split equally');

  let ownerShare = 0;
  const amounts = [];

  if (allCustom) {
    let sum = 0;
    for (const member of resolved) {
      const amount = round2(member.requested_amount);
      if (amount <= 0) throw new ApiError(400, 'Every share must be greater than zero');
      amounts.push(amount);
      sum = round2(sum + amount);
    }
    ownerShare = round2(total - sum);
    if (ownerShare < 0) throw new ApiError(400, 'Member shares add up to more than the transaction amount');
    if (!includeOwner && ownerShare !== 0) {
      throw new ApiError(400, 'Member shares must add up to the full amount when you are not included');
    }
    if (includeOwner && ownerShare < 0.01) {
      throw new ApiError(400, 'Your own share is zero — leave yourself out instead');
    }
  } else {
    const parts = resolved.length + (includeOwner ? 1 : 0);
    const base = Math.floor((total * 100) / parts) / 100;
    if (base <= 0) throw new ApiError(400, 'This amount is too small to split among so many people');
    const remainder = round2(total - base * parts);
    for (let index = 0; index < resolved.length; index += 1) amounts.push(base);
    if (includeOwner) {
      ownerShare = round2(base + remainder);
    } else {
      amounts[amounts.length - 1] = round2(base + remainder);
    }
  }

  const publicToken = crypto.randomBytes(24).toString('hex');

  let created;
  let shareRows;
  try {
    ({ split: created, shareRows } = await sequelize.transaction(async (t) => {
      const split = await Split.create(
        {
          transaction_id: tx.id,
          owner_user_id: userId,
          title: payload.title,
          note: payload.note || null,
          total_amount: total,
          owner_share: ownerShare,
          status: 'open',
          public_token: publicToken,
        },
        { transaction: t }
      );

      const rows = await SplitShare.bulkCreate(
        resolved.map((member, index) => ({
          split_id: split.id,
          user_id: member.user ? member.user.id : null,
          contact_name: member.contact_name,
          contact_email: member.contact_email,
          amount: amounts[index],
          status: 'pending',
        })),
        { returning: true, transaction: t }
      );

      return { split, shareRows: rows };
    }));
  } catch (err) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      throw new ApiError(409, 'This transaction has already been split');
    }
    throw err;
  }

  for (const share of shareRows) {
    if (!share.user_id) continue;
    await notificationService.push({
      userId: share.user_id,
      type: 'split',
      title: 'Split request received',
      body: `${owner.name} added you to "${created.title}". Your share is ₹${Number(share.amount).toLocaleString('en-IN')}.`,
      metadata: {
        split_id: created.id,
        share_id: share.id,
        amount: Number(share.amount),
        public_token: publicToken,
      },
    });
    emitToUser(share.user_id, 'split:updated', { split_id: created.id, status: 'open', action: 'created' });
  }

  logger.info(`Split ${created.id} created by ${userId} for transaction ${tx.id} (${resolved.length} members)`);

  const hydrated = await Split.findByPk(created.id, { include: INCLUDE });
  return mapSplit(hydrated, userId);
}

async function listForUser(userId) {
  const ownedRows = await Split.findAll({
    where: { owner_user_id: userId },
    include: INCLUDE,
    order: [['createdAt', 'DESC']],
  });

  const memberRows = await SplitShare.findAll({
    where: { user_id: userId },
    include: [{ model: Split, include: INCLUDE }],
    order: [['createdAt', 'DESC']],
  });

  const involvedMap = new Map();
  for (const row of memberRows) {
    if (!row.Split || row.Split.owner_user_id === userId) continue;
    involvedMap.set(row.Split.id, row.Split);
  }

  return {
    owned: ownedRows.map((split) => mapSplit(split, userId)),
    involved: [...involvedMap.values()].map((split) => mapSplit(split, userId)),
  };
}

async function detail(userId, id) {
  const split = await loadSplit(id);
  const isOwner = split.owner_user_id === userId;
  const isMember = split.shares.some((share) => share.user_id === userId);
  if (!isOwner && !isMember) throw new ApiError(404, 'Split not found');
  return mapSplit(split, userId);
}

async function byTransaction(userId, transactionId) {
  if (!UUID_PATTERN.test(String(transactionId))) throw new ApiError(404, 'Transaction not found');
  const tx = await Transaction.findOne({
    where: { id: transactionId },
    include: [{ model: Account, attributes: ['id'], where: { user_id: userId }, required: true }],
  });
  if (!tx) throw new ApiError(404, 'Transaction not found');

  const split = await Split.findOne({ where: { transaction_id: tx.id }, include: INCLUDE });
  return split ? mapSplit(split, userId) : null;
}

async function markPaid(userId, splitId, shareId) {
  if (!UUID_PATTERN.test(String(shareId))) throw new ApiError(404, 'Share not found');
  const split = await loadSplit(splitId);
  const share = split.shares.find((item) => item.id === shareId);
  if (!share) throw new ApiError(404, 'Share not found');

  const isOwner = split.owner_user_id === userId;
  const isMember = split.shares.some((item) => item.user_id === userId);
  if (!isOwner && !isMember) throw new ApiError(404, 'Split not found');
  if (!isOwner && share.user_id !== userId) {
    throw new ApiError(403, 'You can only update your own share');
  }
  if (split.status !== 'open') throw new ApiError(409, 'This split is closed');
  if (share.status === 'settled') throw new ApiError(409, 'This share is already settled');
  if (share.status === 'marked_paid') throw new ApiError(409, 'This share is already marked as paid');

  await share.update({ status: 'marked_paid', marked_paid_at: new Date() });

  if (!isOwner) {
    await notificationService.push({
      userId: split.owner_user_id,
      type: 'split',
      title: 'Share marked as paid',
      body: `${share.contact_name} marked ₹${Number(share.amount).toLocaleString('en-IN')} as paid for "${split.title}". Confirm once the money reaches you.`,
      metadata: { split_id: split.id, share_id: share.id, amount: Number(share.amount) },
    });
  }

  const hydrated = await Split.findByPk(split.id, { include: INCLUDE });
  emitSplitUpdate(hydrated, 'share_marked_paid');
  return mapSplit(hydrated, userId);
}

async function confirmShare(userId, splitId, shareId) {
  if (!UUID_PATTERN.test(String(shareId))) throw new ApiError(404, 'Share not found');

  const result = await sequelize.transaction(async (t) => {
    const split = await Split.findByPk(splitId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!split) throw new ApiError(404, 'Split not found');
    if (split.owner_user_id !== userId) {
      const isMember = await SplitShare.count({
        where: { split_id: split.id, user_id: userId },
        transaction: t,
      });
      if (isMember) throw new ApiError(403, 'Only the split owner can confirm settlements');
      throw new ApiError(404, 'Split not found');
    }
    if (split.status !== 'open') throw new ApiError(409, 'This split is closed');

    const share = await SplitShare.findOne({
      where: { id: shareId, split_id: split.id },
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!share) throw new ApiError(404, 'Share not found');
    if (share.status === 'settled') throw new ApiError(409, 'This share is already settled');
    if (share.status !== 'marked_paid') {
      throw new ApiError(409, 'The member has not marked this share as paid yet');
    }

    const account = await Account.findOne({
      where: { user_id: userId },
      order: [['createdAt', 'ASC']],
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!account) throw new ApiError(404, 'No account found to receive this settlement');

    const amount = round2(share.amount);
    account.balance = round2(Number(account.balance) + amount);
    await account.save({ transaction: t });

    const credit = await Transaction.create(
      {
        account_id: account.id,
        type: 'credit',
        amount,
        category: 'Split Settlement',
        description: `Split settlement — ${share.contact_name}'s share`,
        status: 'success',
      },
      { transaction: t }
    );

    await share.update(
      { status: 'settled', settled_at: new Date(), settlement_transaction_id: credit.id },
      { transaction: t }
    );

    const remaining = await SplitShare.count({
      where: { split_id: split.id, status: { [Op.ne]: 'settled' } },
      transaction: t,
    });
    if (remaining === 0) await split.update({ status: 'settled' }, { transaction: t });

    return {
      credit,
      balance: account.balance,
      splitId: split.id,
      splitTitle: split.title,
      shareUserId: share.user_id,
      shareName: share.contact_name,
      amount,
    };
  });

  emitToUser(userId, 'transaction:new', {
    transaction: {
      id: result.credit.id,
      type: 'credit',
      amount: result.amount,
      category: 'Split Settlement',
      description: result.credit.description,
      status: 'success',
      created_at: result.credit.createdAt,
    },
    balance: result.balance,
  });

  if (result.shareUserId) {
    const owner = await User.findByPk(userId);
    await notificationService.push({
      userId: result.shareUserId,
      type: 'split',
      title: 'Split settlement confirmed',
      body: `${owner ? owner.name : 'The payer'} confirmed your ₹${result.amount.toLocaleString('en-IN')} share for "${result.splitTitle}".`,
      metadata: { split_id: result.splitId, amount: result.amount },
    });
  }

  const hydrated = await Split.findByPk(result.splitId, { include: INCLUDE });
  emitSplitUpdate(hydrated, 'share_settled');
  logger.info(`Split ${result.splitId} share ${shareId} settled (${result.amount})`);

  return mapSplit(hydrated, userId);
}

async function cancel(userId, splitId) {
  const split = await loadSplit(splitId);
  if (split.owner_user_id !== userId) {
    const isMember = split.shares.some((share) => share.user_id === userId);
    if (isMember) throw new ApiError(403, 'Only the split owner can cancel this split');
    throw new ApiError(404, 'Split not found');
  }
  if (split.status !== 'open') throw new ApiError(409, 'This split is already closed');

  const settledCount = split.shares.filter((share) => share.status === 'settled').length;
  if (settledCount > 0) throw new ApiError(409, 'Cannot cancel after a settlement has been confirmed');

  await split.update({ status: 'cancelled' });

  for (const share of split.shares) {
    if (!share.user_id) continue;
    await notificationService.push({
      userId: share.user_id,
      type: 'split',
      title: 'Split cancelled',
      body: `"${split.title}" was cancelled by the payer. No payment is needed.`,
      metadata: { split_id: split.id },
    });
  }

  emitSplitUpdate(split, 'cancelled');
  return mapSplit(split, userId);
}

async function publicShow(token) {
  if (!PUBLIC_TOKEN_PATTERN.test(String(token))) throw new ApiError(404, 'Split not found');
  const split = await Split.findOne({
    where: { public_token: String(token) },
    include: [
      { model: User, as: 'Owner', attributes: ['id', 'name'] },
      { model: SplitShare, as: 'shares', attributes: ['id', 'contact_name', 'amount', 'status', 'user_id'] },
      { model: Transaction, attributes: ['description', 'amount', 'createdAt'] },
    ],
  });
  if (!split) throw new ApiError(404, 'Split not found');

  const shares = split.shares || [];
  return {
    title: split.title,
    note: split.note,
    status: split.status,
    total_amount: Number(split.total_amount),
    owner_share: Number(split.owner_share),
    owner_name: split.Owner ? split.Owner.name : 'A customer',
    transaction: split.Transaction
      ? {
          description: split.Transaction.description,
          amount: Number(split.Transaction.amount),
          date: split.Transaction.createdAt,
        }
      : null,
    shares: shares.map((share) => ({
      name: share.contact_name,
      amount: Number(share.amount),
      status: share.status,
      is_app_user: Boolean(share.user_id),
    })),
    totals: mapTotals(shares),
    created_at: split.createdAt,
  };
}

module.exports = {
  create,
  listForUser,
  detail,
  byTransaction,
  markPaid,
  confirmShare,
  cancel,
  publicShow,
  mapSplit,
};
