const Joi = require('joi');
const { ApiError } = require('../middleware/errorHandler');

const schemas = {
  register: Joi.object({
    name: Joi.string().min(2).max(120).required(),
    email: Joi.string().email().max(255).required(),
    password: Joi.string().min(8).max(72).required(),
    phone: Joi.string()
      .pattern(/^[0-9+\-\s]{7,20}$/)
      .allow('', null),
  }),
  login: Joi.object({
    email: Joi.string().email().max(255).required(),
    password: Joi.string().required(),
  }),
  verifyOtp: Joi.object({
    email: Joi.string().email().max(255).required(),
    code: Joi.string().pattern(/^[A-Za-z0-9-]{6,24}$/).required(),
  }),
  mfaCode: Joi.object({
    code: Joi.string().pattern(/^[A-Za-z0-9-]{6,24}$/).required(),
  }),
  refreshToken: Joi.object({
    refresh_token: Joi.string().length(96).hex().required(),
  }),
  transactionQuery: Joi.object({
    category: Joi.string().max(40),
    type: Joi.string().valid('credit', 'debit'),
    from: Joi.date().iso(),
    to: Joi.date().iso(),
    q: Joi.string().max(80),
    limit: Joi.number().integer().min(1).max(100).default(20),
    offset: Joi.number().integer().min(0).default(0),
  }),
  analyticsQuery: Joi.object({
    months: Joi.number().integer().min(1).max(12).default(6),
  }),
  beneficiaryCreate: Joi.object({
    name: Joi.string().min(2).max(120).required(),
    account_number: Joi.string().pattern(/^\d{9,18}$/).required(),
    nickname: Joi.string().max(60).allow('', null),
  }),
  transferCreate: Joi.object({
    from_account_id: Joi.string().uuid(),
    beneficiary_id: Joi.string().uuid(),
    to_account_number: Joi.string().pattern(/^\d{9,18}$/),
    to_name: Joi.string().min(2).max(120),
    amount: Joi.number().positive().precision(2).max(10000000).required(),
    note: Joi.string().max(140).allow('', null),
  }).xor('beneficiary_id', 'to_account_number'),
  transferConfirm: Joi.object({
    code: Joi.string().pattern(/^\d{6}$/).required(),
  }),
  profileUpdate: Joi.object({
    name: Joi.string().min(2).max(120),
    phone: Joi.string()
      .pattern(/^[0-9+\-\s]{7,20}$/)
      .allow('', null),
  }).min(1),
  changePassword: Joi.object({
    current_password: Joi.string().required(),
    new_password: Joi.string().min(8).max(72).required(),
    revoke_other_sessions: Joi.boolean().default(true),
  }),
  statementQuery: Joi.object({
    account_id: Joi.string().uuid().required(),
    from: Joi.date().iso(),
    to: Joi.date().iso(),
    format: Joi.string().valid('csv', 'pdf').default('pdf'),
  }),
  notificationQuery: Joi.object({
    limit: Joi.number().integer().min(1).max(50).default(20),
    offset: Joi.number().integer().min(0).default(0),
    unread_only: Joi.boolean().default(false),
  }),
  kycSubmit: Joi.object({
    full_name: Joi.string().min(2).max(120).required(),
    document_type: Joi.string().valid('aadhaar', 'pan', 'passport', 'voter_id', 'driving_license').required(),
    document_number: Joi.string().pattern(/^[A-Za-z0-9]{6,20}$/).required(),
  }),
  kycReview: Joi.object({
    action: Joi.string().valid('approve', 'reject').required(),
    note: Joi.string().max(255).allow('', null),
  }),
  amlReview: Joi.object({
    action: Joi.string().valid('review', 'dismiss').required(),
    note: Joi.string().max(255).allow('', null),
  }),
  complianceKycQuery: Joi.object({
    status: Joi.string().valid('pending', 'approved', 'rejected', 'all').default('pending'),
  }),
  amlQuery: Joi.object({
    status: Joi.string().valid('open', 'reviewed', 'dismissed', 'all').default('open'),
  }),
  scheduledCreate: Joi.object({
    from_account_id: Joi.string().uuid(),
    beneficiary_id: Joi.string().uuid(),
    to_account_number: Joi.string().pattern(/^\d{9,18}$/),
    to_name: Joi.string().min(2).max(120),
    amount: Joi.number().positive().precision(2).max(10000000).required(),
    note: Joi.string().max(140).allow('', null),
    frequency: Joi.string().valid('once', 'daily', 'weekly', 'monthly').default('monthly'),
    start_at: Joi.date().iso().required(),
  }).xor('beneficiary_id', 'to_account_number'),
  splitCreate: Joi.object({
    transaction_id: Joi.string().uuid().required(),
    title: Joi.string().min(2).max(140).required(),
    note: Joi.string().max(255).allow('', null),
    include_owner: Joi.boolean().default(true),
    members: Joi.array()
      .items(
        Joi.object({
          user_id: Joi.string().uuid(),
          email: Joi.string().email().max(255),
          name: Joi.string().min(2).max(120),
          amount: Joi.number().positive().precision(2).max(10000000),
        }).or('user_id', 'email')
      )
      .min(1)
      .max(10)
      .required(),
  }),
};

function validate(schema) {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.body, { abortEarly: false, stripUnknown: true });
    if (error) {
      return next(new ApiError(400, error.details.map((detail) => detail.message).join(', ')));
    }
    req.body = value;
    return next();
  };
}

function validateQuery(schema) {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.query, { abortEarly: false, stripUnknown: true });
    if (error) {
      return next(new ApiError(400, error.details.map((detail) => detail.message).join(', ')));
    }
    req.validatedQuery = value;
    return next();
  };
}

module.exports = { schemas, validate, validateQuery };
