module.exports = (sequelize, DataTypes) => {
  const AmlAlert = sequelize.define('AmlAlert', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    transaction_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    rule: {
      type: DataTypes.STRING(40),
      allowNull: false,
    },
    severity: {
      type: DataTypes.ENUM('low', 'medium', 'high'),
      allowNull: false,
      defaultValue: 'medium',
    },
    description: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    details: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM('open', 'reviewed', 'dismissed'),
      allowNull: false,
      defaultValue: 'open',
    },
    reviewer_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    review_note: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    reviewed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  }, {
    tableName: 'aml_alerts',
    indexes: [
      { fields: ['status', 'created_at'] },
      { fields: ['user_id', 'created_at'] },
    ],
  });

  return AmlAlert;
};
