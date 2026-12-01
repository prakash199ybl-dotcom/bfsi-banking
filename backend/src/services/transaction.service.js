const { Op, QueryTypes } = require('sequelize');
const models = require('../models');
const { ApiError } = require('../middleware/errorHandler');

const { sequelize, Account, Transaction, Beneficiary } = models;

const UUID_PATTERN = /^[0-9a-f-]{36}$/i;

function mapTransaction(tx) {
  return {
    id: tx.id,
    type: tx.type,
    amount: Number(tx.amount),
    category: tx.category,
    description: tx.description,
    status: tx.status,
    created_at: tx.createdAt,
    account: tx.Account
      ? {
          id: tx.Account.id,
          account_number: tx.Account.account_number,
          account_type: tx.Account.account_type,
        }
      : undefined,
    beneficiary: tx.Beneficiary
      ? { id: tx.Beneficiary.id, name: tx.Beneficiary.name, nickname: tx.Beneficiary.nickname }
      : null,
  };
}

function endOfDay(value) {
  const date = new Date(value);
  date.setHours(23, 59, 59, 999);
  return date;
}

async function list(userId, filters) {
  const { category, type, from, to, q, limit, offset } = filters;

  const where = {};
  if (type) where.type = type;
  if (category) where.category = category;
  if (q) {
    where[Op.or] = [
      { description: { [Op.iLike]: `%${q}%` } },
      { category: { [Op.iLike]: `%${q}%` } },
    ];
  }
  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt[Op.gte] = new Date(from);
    if (to) where.createdAt[Op.lte] = endOfDay(to);
  }

  const { rows, count } = await Transaction.findAndCountAll({
    where,
    include: [
      {
        model: Account,
        attributes: ['id', 'account_number', 'account_type'],
        where: { user_id: userId },
        required: true,
      },
      { model: Beneficiary, attributes: ['id', 'name', 'nickname'], required: false },
    ],
    order: [['createdAt', 'DESC']],
    limit,
    offset,
    distinct: true,
  });

  return {
    items: rows.map(mapTransaction),
    pagination: {
      total: count,
      limit,
      offset,
      has_more: offset + rows.length < count,
    },
  };
}

async function detail(userId, transactionId) {
  if (!UUID_PATTERN.test(String(transactionId))) throw new ApiError(404, 'Transaction not found');

  const tx = await Transaction.findOne({
    where: { id: transactionId },
    include: [
      { model: Account, attributes: ['id', 'account_number', 'account_type'], where: { user_id: userId }, required: true },
      { model: Beneficiary, attributes: ['id', 'name', 'nickname'], required: false },
    ],
  });
  if (!tx) throw new ApiError(404, 'Transaction not found');
  return mapTransaction(tx);
}

async function analytics(userId, { months }) {
  const start = new Date();
  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  start.setMonth(start.getMonth() - (months - 1));

  const common = { replacements: { userId, start }, type: QueryTypes.SELECT };

  const [summary] = await sequelize.query(
    `SELECT
       COALESCE(SUM(CASE WHEN t.type = 'debit' THEN t.amount ELSE 0 END), 0) AS total_debit,
       COALESCE(SUM(CASE WHEN t.type = 'credit' THEN t.amount ELSE 0 END), 0) AS total_credit,
       COUNT(*)::int AS count
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE a.user_id = :userId AND t.created_at >= :start`,
    common
  );

  const byCategory = await sequelize.query(
    `SELECT t.category, SUM(t.amount) AS total, COUNT(*)::int AS count
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE a.user_id = :userId AND t.type = 'debit' AND t.created_at >= :start
     GROUP BY t.category
     ORDER BY total DESC`,
    common
  );

  const monthly = await sequelize.query(
    `SELECT to_char(t.created_at, 'YYYY-MM') AS month,
       COALESCE(SUM(CASE WHEN t.type = 'credit' THEN t.amount ELSE 0 END), 0) AS credit,
       COALESCE(SUM(CASE WHEN t.type = 'debit' THEN t.amount ELSE 0 END), 0) AS debit
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE a.user_id = :userId AND t.created_at >= :start
     GROUP BY 1
     ORDER BY 1`,
    common
  );

  const round = (value) => Math.round(Number(value) * 100) / 100;

  return {
    range: { from: start.toISOString(), months },
    summary: {
      total_debit: round(summary.total_debit),
      total_credit: round(summary.total_credit),
      count: summary.count,
    },
    by_category: byCategory.map((row) => ({
      category: row.category,
      total: round(row.total),
      count: row.count,
    })),
    monthly: monthly.map((row) => ({
      month: row.month,
      credit: round(row.credit),
      debit: round(row.debit),
    })),
  };
}

module.exports = { list, detail, analytics, mapTransaction };
