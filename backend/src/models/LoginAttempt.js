module.exports = (sequelize, DataTypes) => {
  const LoginAttempt = sequelize.define('LoginAttempt', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: true,
    },
    ip_address: {
      type: DataTypes.STRING(45),
      allowNull: true,
    },
    device_info: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: {},
    },
    risk_score: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    status: {
      type: DataTypes.ENUM('success', 'otp_sent', 'blocked', 'failed'),
      allowNull: false,
    },
  }, {
    tableName: 'login_attempts',
    indexes: [{ fields: ['user_id', 'created_at'] }],
  });

  return LoginAttempt;
};
