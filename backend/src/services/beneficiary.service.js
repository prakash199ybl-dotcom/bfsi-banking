const models = require('../models');
const { ApiError } = require('../middleware/errorHandler');

const { Beneficiary } = models;

const UUID_PATTERN = /^[0-9a-f-]{36}$/i;

function mapBeneficiary(beneficiary) {
  return {
    id: beneficiary.id,
    name: beneficiary.name,
    account_number: beneficiary.account_number,
    nickname: beneficiary.nickname,
    created_at: beneficiary.createdAt,
  };
}

async function list(userId) {
  const rows = await Beneficiary.findAll({
    where: { user_id: userId },
    order: [['createdAt', 'DESC']],
  });
  return rows.map(mapBeneficiary);
}

async function create(userId, { name, account_number, nickname }) {
  const existing = await Beneficiary.findOne({ where: { user_id: userId, account_number } });
  if (existing) throw new ApiError(409, 'This account is already in your beneficiaries');

  const beneficiary = await Beneficiary.create({ user_id: userId, name, account_number, nickname });
  return mapBeneficiary(beneficiary);
}

async function remove(userId, id) {
  if (!UUID_PATTERN.test(String(id))) throw new ApiError(404, 'Beneficiary not found');
  const deleted = await Beneficiary.destroy({ where: { id, user_id: userId } });
  if (!deleted) throw new ApiError(404, 'Beneficiary not found');
}

async function getOwned(userId, id) {
  if (!UUID_PATTERN.test(String(id))) throw new ApiError(404, 'Beneficiary not found');
  const beneficiary = await Beneficiary.findOne({ where: { id, user_id: userId } });
  if (!beneficiary) throw new ApiError(404, 'Beneficiary not found');
  return beneficiary;
}

async function findOrCreateForTransfer(userId, { accountNumber, name }) {
  const existing = await Beneficiary.findOne({
    where: { user_id: userId, account_number: accountNumber },
  });
  if (existing) return { beneficiary: existing, created: false };

  const beneficiary = await Beneficiary.create({
    user_id: userId,
    name: name || 'External account',
    account_number: accountNumber,
  });
  return { beneficiary, created: true };
}

async function countByUser(userId) {
  return Beneficiary.count({ where: { user_id: userId } });
}

module.exports = {
  list,
  create,
  remove,
  getOwned,
  findOrCreateForTransfer,
  countByUser,
  mapBeneficiary,
  UUID_PATTERN,
};
