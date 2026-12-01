module.exports = (sequelize, DataTypes) => {
  const ScheduledTransfer = sequelize.define('ScheduledTransfer', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    from_account_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    beneficiary_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    to_account_number: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    to_name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    note: {
      type: DataTypes.STRING(140),
      allowNull: true,
    },
    frequency: {
      type: DataTypes.ENUM('once', 'daily', 'weekly', 'monthly'),
      allowNull: false,
      defaultValue: 'monthly',
    },
    next_run_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    last_run_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    run_count: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    status: {
      type: DataTypes.ENUM('active', 'paused', 'cancelled', 'completed'),
      allowNull: false,
      defaultValue: 'active',
    },
    failure_reason: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
  }, {
    tableName: 'scheduled_transfers',
    indexes: [
      { fields: ['status', 'next_run_at'] },
      { fields: ['user_id', 'created_at'] },
    ],
  });

  return ScheduledTransfer;
};
