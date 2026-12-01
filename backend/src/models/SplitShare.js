module.exports = (sequelize, DataTypes) => {
  const SplitShare = sequelize.define('SplitShare', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    split_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    contact_name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    contact_email: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    status: {
      type: DataTypes.ENUM('pending', 'marked_paid', 'settled'),
      allowNull: false,
      defaultValue: 'pending',
    },
    marked_paid_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    settled_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    settlement_transaction_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
  }, {
    tableName: 'split_shares',
    indexes: [
      { fields: ['split_id', 'status'] },
      { fields: ['user_id'] },
    ],
  });

  return SplitShare;
};
