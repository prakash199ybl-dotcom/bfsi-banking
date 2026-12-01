const nodemailer = require('nodemailer');
const { env } = require('../config/env');
const logger = require('../utils/logger');

let transport = null;

if (env.smtp.host) {
  transport = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
  });
}

async function sendMail({ to, subject, text }) {
  if (!transport) {
    logger.info(`[dev mail] to=${to} | ${subject}\n${text}`);
    return;
  }
  await transport.sendMail({ from: env.smtp.from, to, subject, text });
}

function sendOtpEmail(user, code) {
  const minutes = Math.round(env.otpTtlSeconds / 60);
  return sendMail({
    to: user.email,
    subject: 'Your BFSI demo verification code',
    text: `Hi ${user.name},\n\nYour verification code is ${code}. It expires in ${minutes} minutes.\n\nIf this wasn't you, ignore this email.`,
  });
}

function sendRiskAlertEmail(user, score) {
  return sendMail({
    to: user.email,
    subject: 'Security alert: high-risk login attempt',
    text: `A sign-in to your account required extra verification (risk score ${score}). If this was you, no action is needed. Otherwise change your password from Security settings.`,
  });
}

module.exports = { sendMail, sendOtpEmail, sendRiskAlertEmail };
