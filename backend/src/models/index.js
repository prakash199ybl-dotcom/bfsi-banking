const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const User = require('./User')(sequelize, DataTypes);
const Account = require('./Account')(sequelize, DataTypes);
const Transaction = require('./Transaction')(sequelize, DataTypes);
const Beneficiary = require('./Beneficiary')(sequelize, DataTypes);
const LoginAttempt = require('./LoginAttempt')(sequelize, DataTypes);
const Device = require('./Device')(sequelize, DataTypes);
const Notification = require('./Notification')(sequelize, DataTypes);
const KycSubmission = require('./KycSubmission')(sequelize, DataTypes);
const AmlAlert = require('./AmlAlert')(sequelize, DataTypes);
const ScheduledTransfer = require('./ScheduledTransfer')(sequelize, DataTypes);
const Split = require('./Split')(sequelize, DataTypes);
const SplitShare = require('./SplitShare')(sequelize, DataTypes);
const MfaRecoveryCode = require('./MfaRecoveryCode')(sequelize, DataTypes);

User.hasMany(Account, { foreignKey: 'user_id', onDelete: 'CASCADE' });
Account.belongsTo(User, { foreignKey: 'user_id' });

Account.hasMany(Transaction, { foreignKey: 'account_id', onDelete: 'CASCADE' });
Transaction.belongsTo(Account, { foreignKey: 'account_id' });

User.hasMany(Beneficiary, { foreignKey: 'user_id', onDelete: 'CASCADE' });
Beneficiary.belongsTo(User, { foreignKey: 'user_id' });

Beneficiary.hasMany(Transaction, { foreignKey: 'beneficiary_id', onDelete: 'SET NULL' });
Transaction.belongsTo(Beneficiary, { foreignKey: 'beneficiary_id' });

User.hasMany(LoginAttempt, { foreignKey: 'user_id', onDelete: 'CASCADE' });
LoginAttempt.belongsTo(User, { foreignKey: 'user_id' });

User.hasMany(Device, { foreignKey: 'user_id', onDelete: 'CASCADE' });
Device.belongsTo(User, { foreignKey: 'user_id' });

User.hasMany(Notification, { foreignKey: 'user_id', onDelete: 'CASCADE' });
Notification.belongsTo(User, { foreignKey: 'user_id' });

User.hasMany(KycSubmission, { foreignKey: 'user_id', onDelete: 'CASCADE' });
KycSubmission.belongsTo(User, { foreignKey: 'user_id' });

User.hasMany(AmlAlert, { foreignKey: 'user_id', onDelete: 'CASCADE' });
AmlAlert.belongsTo(User, { foreignKey: 'user_id' });
Transaction.hasMany(AmlAlert, { foreignKey: 'transaction_id', onDelete: 'SET NULL' });
AmlAlert.belongsTo(Transaction, { foreignKey: 'transaction_id' });

User.hasMany(ScheduledTransfer, { foreignKey: 'user_id', onDelete: 'CASCADE' });
ScheduledTransfer.belongsTo(User, { foreignKey: 'user_id' });
Account.hasMany(ScheduledTransfer, { foreignKey: 'from_account_id', onDelete: 'CASCADE' });
ScheduledTransfer.belongsTo(Account, { foreignKey: 'from_account_id' });

Transaction.hasOne(Split, { foreignKey: 'transaction_id', onDelete: 'CASCADE' });
Split.belongsTo(Transaction, { foreignKey: 'transaction_id' });

User.hasMany(Split, { foreignKey: 'owner_user_id', onDelete: 'CASCADE' });
Split.belongsTo(User, { as: 'Owner', foreignKey: 'owner_user_id' });

Split.hasMany(SplitShare, { foreignKey: 'split_id', as: 'shares', onDelete: 'CASCADE' });
SplitShare.belongsTo(Split, { foreignKey: 'split_id' });

User.hasMany(SplitShare, { foreignKey: 'user_id', onDelete: 'SET NULL' });
SplitShare.belongsTo(User, { foreignKey: 'user_id' });

User.hasMany(MfaRecoveryCode, { foreignKey: 'user_id', onDelete: 'CASCADE' });
MfaRecoveryCode.belongsTo(User, { foreignKey: 'user_id' });

module.exports = {
  sequelize,
  User,
  Account,
  Transaction,
  Beneficiary,
  LoginAttempt,
  Device,
  Notification,
  KycSubmission,
  AmlAlert,
  ScheduledTransfer,
  Split,
  SplitShare,
  MfaRecoveryCode,
};
