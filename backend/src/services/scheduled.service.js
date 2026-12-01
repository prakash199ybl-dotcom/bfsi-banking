const { Op } = require('sequelize');
const models = require('../models');
const { ApiError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const transferService = require('./transfer.service');
const beneficiaryService = require('./beneficiary.service');
const notificationService = require('./notification.service');

const { Account, ScheduledTransfer } = models;
const UUID_PATTERN = /^[0-9a-f-]{36}$/i;

function mapScheduled(row) {
  return {
    id: row.id,
    from_account_id: row.from_account_id,
    beneficiary_id: row.beneficiary_id,
    to_account_number: row.to_account_number,
    to_name: row.to_name,
    amount: Number(row.amount),
    note: row.note,
    frequency: row.frequency,
    next_run_at: row.next_run_at,
    last_run_at: row.last_run_at,
    run_count: row.run_count,
    status: row.status,
    failure_reason: row.failure_reason,
    created_at: row.createdAt,
  };
}

function advance(date, frequency) {
  const next = new Date(date);
  if (frequency === 'daily') next.setDate(next.getDate() + 1);
  else if (frequency === 'weekly') next.setDate(next.getDate() + 7);
  else if (frequency === 'monthly') next.setMonth(next.getMonth() + 1);
  return next;
}

async function list(userId) {
  const rows = await ScheduledTransfer.findAll({
    where: { user_id: userId },
    order: [['createdAt', 'DESC']],
  });
  return rows.map(mapScheduled);
}

async function resolveSource(userId, accountId) {
  if (accountId) {
    const account = await Account.findOne({ where: { id: accountId, user_id: userId } });
    if (!account) throw new ApiError(404, 'Source account not found');
    return account;
  }
  const account = await Account.findOne({ where: { user_id: userId }, order: [['createdAt', 'ASC']] });
  if (!account) throw new ApiError(404, 'No account found');
  return account;
}

async function create(userId, payload) {
  const account = await resolveSource(userId, payload.from_account_id);

  let accountNumber = payload.to_account_number;
  let toName = payload.to_name;
  let beneficiaryId = null;

  if (payload.beneficiary_id) {
    const beneficiary = await beneficiaryService.getOwned(userId, payload.beneficiary_id);
    accountNumber = beneficiary.account_number;
    toName = beneficiary.nickname || beneficiary.name;
    beneficiaryId = beneficiary.id;
  }

  if (!accountNumber || !toName) throw new ApiError(400, 'Payee details are required');
  if (accountNumber === account.account_number) throw new ApiError(400, 'You cannot schedule a transfer to the same account');

  const startAt = new Date(payload.start_at);
  if (Number.isNaN(startAt.getTime())) throw new ApiError(400, 'Invalid start date');
  if (startAt.getTime() <= Date.now()) throw new ApiError(400, 'Start date must be in the future');

  const row = await ScheduledTransfer.create({
    user_id: userId,
    from_account_id: account.id,
    beneficiary_id: beneficiaryId,
    to_account_number: accountNumber,
    to_name: toName,
    amount: payload.amount,
    note: payload.note || null,
    frequency: payload.frequency,
    next_run_at: startAt,
    status: 'active',
  });

  return mapScheduled(row);
}

async function findOwned(userId, id) {
  if (!UUID_PATTERN.test(String(id))) throw new ApiError(404, 'Scheduled transfer not found');
  const row = await ScheduledTransfer.findOne({ where: { id, user_id: userId } });
  if (!row) throw new ApiError(404, 'Scheduled transfer not found');
  return row;
}

async function pause(userId, id) {
  const row = await findOwned(userId, id);
  if (row.status !== 'active') throw new ApiError(409, 'Only an active schedule can be paused');
  await row.update({ status: 'paused' });
  return mapScheduled(row);
}

async function resume(userId, id) {
  const row = await findOwned(userId, id);
  if (row.status !== 'paused') throw new ApiError(409, 'Only a paused schedule can be resumed');

  const nextRun = new Date(row.next_run_at);
  if (nextRun.getTime() <= Date.now()) nextRun.setTime(Date.now() + 60 * 1000);

  await row.update({ status: 'active', next_run_at: nextRun, failure_reason: null });
  return mapScheduled(row);
}

async function cancel(userId, id) {
  const row = await findOwned(userId, id);
  if (row.status === 'cancelled' || row.status === 'completed') {
    throw new ApiError(409, 'This schedule is already closed');
  }
  await row.update({ status: 'cancelled' });
  return mapScheduled(row);
}

async function processDue(limit = 20) {
  const due = await ScheduledTransfer.findAll({
    where: { status: 'active', next_run_at: { [Op.lte]: new Date() } },
    order: [['next_run_at', 'ASC']],
    limit,
  });

  const results = [];
  for (const row of due) {
    const pending = {
      fromAccountId: row.from_account_id,
      toAccountNumber: row.to_account_number,
      toName: row.to_name,
      beneficiaryId: row.beneficiary_id,
      amount: Number(row.amount),
    };

    try {
      await transferService.execute(row.user_id, pending);

      const nextRun = row.frequency === 'once' ? null : advance(row.next_run_at, row.frequency);
      await row.update({
        last_run_at: new Date(),
        run_count: row.run_count + 1,
        next_run_at: nextRun || row.next_run_at,
        status: row.frequency === 'once' ? 'completed' : 'active',
        failure_reason: null,
      });

      await notificationService.push({
        userId: row.user_id,
        type: 'transfer',
        title: 'Scheduled transfer executed',
        body: `₹${Number(row.amount).toLocaleString('en-IN')} sent to ${row.to_name}.`,
      });

      results.push({ id: row.id, status: 'executed' });
    } catch (err) {
      const reason = (err.message || 'Unknown error').slice(0, 250);
      await row.update({ last_run_at: new Date(), status: 'paused', failure_reason: reason });
      await notificationService.push({
        userId: row.user_id,
        type: 'system',
        title: 'Scheduled transfer paused',
        body: `Your scheduled transfer to ${row.to_name} could not run: ${reason}`,
      });
      logger.warn(`Scheduled transfer ${row.id} failed: ${reason}`);
      results.push({ id: row.id, status: 'failed', error: reason });
    }
  }

  return results;
}

let timer = null;

function startScheduler(intervalMs = 60000) {
  if (timer) return timer;
  timer = setInterval(() => {
    processDue().catch((err) => logger.error(`Scheduled transfer runner failed: ${err.message}`));
  }, intervalMs);
  if (typeof timer.unref === 'function') timer.unref();
  logger.info(`Scheduled transfer runner started (every ${Math.round(intervalMs / 1000)}s)`);
  return timer;
}

function stopScheduler() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

module.exports = { list, create, pause, resume, cancel, processDue, startScheduler, stopScheduler, mapScheduled };
