module.exports = (sequelize, DataTypes) => {
  const MfaRecoveryCode = sequelize.define('MfaRecoveryCode', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    code_hash: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    used_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  }, {
    tableName: 'mfa_recovery_codes',
  });

  return MfaRecoveryCode;
};
