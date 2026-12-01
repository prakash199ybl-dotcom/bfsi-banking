const { QueryTypes } = require('sequelize');
const sequelize = require('../config/db');

const WEIGHTS = {
  amount_5x_avg: 50,
  amount_3x_avg: 35,
  new_beneficiary: 30,
  first_transfer: 20,
  rapid_transfers: 25,
  unusual_hour: 15,
};

const LEVELS = { ALLOW: 'allow', CONFIRM: 'confirm', BLOCK: 'block' };

function decide(score) {
  if (score >= 70) return LEVELS.BLOCK;
  if (score >= 40) return LEVELS.CONFIRM;
  return LEVELS.ALLOW;
}

function isUnusualHour(date = new Date()) {
  const hour = date.getHours();
  return hour >= 0 && hour < 6;
}

async function assess({ accountId, amount, beneficiary, isNewBeneficiary }) {
  const reasons = [];
  let score = 0;

  const [stats] = await sequelize.query(
    `SELECT
       COALESCE(AVG(amount), 0) AS avg_amount,
       COUNT(*) FILTER (WHERE category = 'Transfer') AS transfer_count,
       COUNT(*) FILTER (
         WHERE category = 'Transfer' AND created_at >= NOW() - INTERVAL '10 minutes'
       ) AS recent_transfer_count
     FROM transactions
     WHERE account_id = :accountId AND type = 'debit' AND created_at >= NOW() - INTERVAL '60 days'`,
    { replacements: { accountId }, type: QueryTypes.SELECT }
  );

  const avgAmount = Number(stats.avg_amount) || 0;
  const transferCount = Number(stats.transfer_count) || 0;
  const recentTransferCount = Number(stats.recent_transfer_count) || 0;

  if (avgAmount > 0 && amount > avgAmount * 5) {
    score += WEIGHTS.amount_5x_avg;
    reasons.push('Amount is more than 5x your usual spend');
  } else if (avgAmount > 0 && amount > avgAmount * 3) {
    score += WEIGHTS.amount_3x_avg;
    reasons.push('Amount is more than 3x your usual spend');
  }

  if (isNewBeneficiary || (beneficiary && beneficiary.createdAt && Date.now() - new Date(beneficiary.createdAt).getTime() < 24 * 3600 * 1000)) {
    score += WEIGHTS.new_beneficiary;
    reasons.push('Payee was added in the last 24 hours');
  }

  if (transferCount === 0) {
    score += WEIGHTS.first_transfer;
    reasons.push('This is your first transfer');
  }

  if (recentTransferCount >= 3) {
    score += WEIGHTS.rapid_transfers;
    reasons.push('3 or more transfers in the last 10 minutes');
  }

  if (isUnusualHour()) {
    score += WEIGHTS.unusual_hour;
    reasons.push('Transfer attempted during unusual hours (12am–6am)');
  }

  score = Math.min(score, 100);
  return { score, reasons, level: decide(score), avgAmount };
}

module.exports = { assess, decide, isUnusualHour, WEIGHTS, LEVELS };
