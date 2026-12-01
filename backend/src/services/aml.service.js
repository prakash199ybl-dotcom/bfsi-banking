const { Op, QueryTypes } = require('sequelize');
const models = require('../models');
const sequelize = models.sequelize;
const { ApiError } = require('../middleware/errorHandler');
const { env } = require('../config/env');
const logger = require('../utils/logger');

const { AmlAlert, User, Transaction } = models;
const UUID_PATTERN = /^[0-9a-f-]{36}$/i;

function mapAlert(row) {
  return {
    id: row.id,
    rule: row.rule,
    severity: row.severity,
    description: row.description,
    details: row.details,
    status: row.status,
    review_note: row.review_note,
    reviewed_at: row.reviewed_at,
    created_at: row.createdAt,
    ...(row.User ? { user: { id: row.User.id, name: row.User.name, email: row.User.email } } : {}),
    ...(row.Transaction
      ? {
          transaction: {
            id: row.Transaction.id,
            amount: Number(row.Transaction.amount),
            type: row.Transaction.type,
            description: row.Transaction.description,
          },
        }
      : {}),
  };
}

async function evaluate({ userId, transaction }) {
  if (!transaction || transaction.type !== 'debit') return [];

  const limit = env.aml.structuringLimit;
  const amount = Number(transaction.amount);
  const candidates = [];

  if (amount >= limit) {
    candidates.push({
      rule: 'large_transaction',
      severity: 'high',
      description: `A single debit of ₹${amount.toLocaleString('en-IN')} meets the ₹${limit.toLocaleString('en-IN')} reporting threshold`,
      details: { amount, threshold: limit },
    });
  }

  if (amount >= limit * 0.9 && amount < limit) {
    const [row] = await sequelize.query(
      `SELECT COUNT(*)::int AS cnt FROM transactions
       WHERE account_id = :accountId AND type = 'debit'
         AND amount >= :low AND amount < :high
         AND created_at >= NOW() - INTERVAL '24 hours'`,
      {
        replacements: { accountId: transaction.account_id, low: limit * 0.9, high: limit },
        type: QueryTypes.SELECT,
      }
    );
    if (row.cnt >= 3) {
      candidates.push({
        rule: 'structuring',
        severity: 'high',
        description: `${row.cnt} debits just below the ₹${limit.toLocaleString('en-IN')} threshold in the last 24 hours`,
        details: { count: row.cnt, threshold: limit },
      });
    }
  }

  if (amount >= 10000) {
    const [row] = await sequelize.query(
      `SELECT COUNT(*)::int AS cnt FROM transactions
       WHERE account_id = :accountId AND type = 'debit' AND amount >= 10000
         AND created_at >= NOW() - INTERVAL '10 minutes'`,
      { replacements: { accountId: transaction.account_id }, type: QueryTypes.SELECT }
    );
    if (row.cnt >= 5) {
      candidates.push({
        rule: 'high_velocity',
        severity: 'medium',
        description: `${row.cnt} high-value debits within 10 minutes`,
        details: { count: row.cnt },
      });
    }
  }

  const created = [];
  for (const candidate of candidates) {
    const duplicate = await AmlAlert.findOne({
      where: {
        user_id: userId,
        rule: candidate.rule,
        status: 'open',
        createdAt: { [Op.gte]: new Date(Date.now() - 24 * 3600 * 1000) },
      },
    });
    if (duplicate) continue;

    const alert = await AmlAlert.create({
      user_id: userId,
      transaction_id: transaction.id,
      rule: candidate.rule,
      severity: candidate.severity,
      description: candidate.description,
      details: { ...candidate.details, transaction_id: transaction.id },
    });
    logger.warn(`AML alert: rule=${candidate.rule} user=${userId} amount=${amount}`);
    created.push(mapAlert(alert));
  }

  return created;
}

async function list({ status: statusFilter = 'open' } = {}) {
  const rows = await AmlAlert.findAll({
    where: statusFilter && statusFilter !== 'all' ? { status: statusFilter } : undefined,
    include: [
      { model: User, attributes: ['id', 'name', 'email'] },
      { model: Transaction, attributes: ['id', 'amount', 'type', 'description'], required: false },
    ],
    order: [['createdAt', 'DESC']],
    limit: 100,
  });
  return rows.map(mapAlert);
}

async function review(reviewerId, id, { action, note }) {
  if (!UUID_PATTERN.test(String(id))) throw new ApiError(404, 'Alert not found');
  const alert = await AmlAlert.findByPk(id);
  if (!alert) throw new ApiError(404, 'Alert not found');
  if (alert.status !== 'open') throw new ApiError(409, 'This alert has already been closed');

  await alert.update({
    status: action === 'dismiss' ? 'dismissed' : 'reviewed',
    reviewer_id: reviewerId,
    review_note: note || null,
    reviewed_at: new Date(),
  });

  return mapAlert(alert);
}

module.exports = { evaluate, list, review, mapAlert };
