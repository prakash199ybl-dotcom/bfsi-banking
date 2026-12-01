module.exports = (sequelize, DataTypes) => {
  const KycSubmission = sequelize.define('KycSubmission', {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    full_name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    document_type: {
      type: DataTypes.ENUM('aadhaar', 'pan', 'passport', 'voter_id', 'driving_license'),
      allowNull: false,
    },
    document_number_last4: {
      type: DataTypes.STRING(4),
      allowNull: false,
    },
    document_number_hash: {
      type: DataTypes.STRING(64),
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('pending', 'approved', 'rejected'),
      allowNull: false,
      defaultValue: 'pending',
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
    tableName: 'kyc_submissions',
    indexes: [{ fields: ['user_id', 'status'] }, { fields: ['status', 'created_at'] }],
  });

  return KycSubmission;
};
