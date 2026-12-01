module.exports = (sequelize, DataTypes) => {
  const Transaction = sequelize.define('Transaction', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    account_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    type: {
      type: DataTypes.ENUM('credit', 'debit'),
      allowNull: false,
    },
    amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    category: {
      type: DataTypes.STRING(40),
      allowNull: false,
      defaultValue: 'Others',
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    beneficiary_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('success', 'pending', 'failed'),
      allowNull: false,
      defaultValue: 'success',
    },
  }, {
    tableName: 'transactions',
    indexes: [
      { fields: ['account_id', 'created_at'] },
      { fields: ['category'] },
      { fields: ['status'] },
    ],
  });

  return Transaction;
};
