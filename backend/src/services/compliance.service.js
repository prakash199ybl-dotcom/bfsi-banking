const { Op } = require('sequelize');
const models = require('../models');
const amlService = require('./aml.service');

const { User, Transaction, AmlAlert, KycSubmission } = models;

async function overview() {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [openAlerts, pendingKyc, customers, transactionsToday] = await Promise.all([
    AmlAlert.count({ where: { status: 'open' } }),
    KycSubmission.count({ where: { status: 'pending' } }),
    User.count({ where: { role: 'customer' } }),
    Transaction.count({ where: { createdAt: { [Op.gte]: startOfDay } } }),
  ]);

  const recentAlerts = (await amlService.list({ status: 'open' })).slice(0, 5);

  return {
    open_aml_alerts: openAlerts,
    pending_kyc: pendingKyc,
    total_customers: customers,
    transactions_today: transactionsToday,
    recent_alerts: recentAlerts,
  };
}

module.exports = { overview };
