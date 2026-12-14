const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 5432),
    name: process.env.DB_NAME || 'bfsi_banking',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    ssl: process.env.DB_SSL === 'true',
  },
  redisUrl: process.env.REDIS_URL || '',
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || '',
    refreshSecret: process.env.JWT_REFRESH_SECRET || '',
    accessTtl: process.env.ACCESS_TOKEN_TTL || '15m',
    refreshTtl: process.env.REFRESH_TOKEN_TTL || '7d',
  },
  otpTtlSeconds: Number(process.env.OTP_TTL_SECONDS || 300),
  demoOtp: process.env.DEMO_OTP || '',
  mfaEncryptionKey: process.env.MFA_ENCRYPTION_KEY || '',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  publicAppUrl: process.env.PUBLIC_APP_URL || 'http://localhost:5173',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'no-reply@bfsi-demo.local',
  },
  aml: {
    structuringLimit: Number(process.env.AML_STRUCTURING_LIMIT || 50000),
  },
  kyc: {
    unverifiedTransferLimit: Number(process.env.KYC_UNVERIFIED_TRANSFER_LIMIT || 10000),
  },
};

const required = [];
if (!env.db.password) required.push('DB_PASSWORD');
if (!env.jwt.accessSecret) required.push('JWT_ACCESS_SECRET');
if (!env.jwt.refreshSecret) required.push('JWT_REFRESH_SECRET');

if (required.length && env.nodeEnv === 'production') {
  throw new Error(`Missing required env vars: ${required.join(', ')}`);
}

module.exports = { env };
