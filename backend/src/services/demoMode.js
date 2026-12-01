const { env } = require('../config/env');

function demoOtpCode(user, config = env) {
  if (!config.demoOtp) return null;
  const isDemoAccount = /@demo\.in$/i.test(user.email || '');
  return isDemoAccount || !config.smtp.host ? config.demoOtp : null;
}

module.exports = { demoOtpCode };
