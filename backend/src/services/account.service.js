const models = require('../models');
const { ApiError } = require('../middleware/errorHandler');

const { Account, Transaction, Beneficiary } = models;

const UUID_PATTERN = /^[0-9a-f-]{36}$/i;

function mapAccount(account) {
  return {
    id: account.id,
    account_number: account.account_number,
    account_type: account.account_type,
    balance: Number(account.balance),
    created_at: account.createdAt,
  };
}

async function list(userId) {
  const accounts = await Account.findAll({
    where: { user_id: userId },
    order: [['createdAt', 'ASC']],
  });
  return accounts.map(mapAccount);
}

async function detail(userId, accountId) {
  if (!UUID_PATTERN.test(String(accountId))) throw new ApiError(404, 'Account not found');

  const account = await Account.findOne({ where: { id: accountId, user_id: userId } });
  if (!account) throw new ApiError(404, 'Account not found');

  const recent = await Transaction.findAll({
    where: { account_id: account.id },
    include: [{ model: Beneficiary, attributes: ['id', 'name', 'nickname'], required: false }],
    order: [['createdAt', 'DESC']],
    limit: 10,
  });

  return {
    ...mapAccount(account),
    recent_transactions: recent.map((tx) => ({
      id: tx.id,
      type: tx.type,
      amount: Number(tx.amount),
      category: tx.category,
      description: tx.description,
      status: tx.status,
      created_at: tx.createdAt,
      beneficiary: tx.Beneficiary ? { id: tx.Beneficiary.id, name: tx.Beneficiary.name } : null,
    })),
  };
}

module.exports = { list, detail, mapAccount };
