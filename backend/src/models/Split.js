module.exports = (sequelize, DataTypes) => {
  const Split = sequelize.define('Split', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    transaction_id: {
      type: DataTypes.UUID,
      allowNull: false,
      unique: true,
    },
    owner_user_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING(140),
      allowNull: false,
    },
    note: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    total_amount: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      validate: { min: 0.01 },
    },
    owner_share: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: 0,
    },
    status: {
      type: DataTypes.ENUM('open', 'settled', 'cancelled'),
      allowNull: false,
      defaultValue: 'open',
    },
    public_token: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
    },
  }, {
    tableName: 'splits',
    indexes: [
      { fields: ['owner_user_id', 'created_at'] },
      { fields: ['public_token'] },
    ],
  });

  return Split;
};
