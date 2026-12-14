const bcrypt = require('bcrypt');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const models = require('../models');
const { redis } = require('../config/redis');
const { env } = require('../config/env');
const riskEngine = require('./riskEngine');
const otp = require('./otp.service');
const mfa = require('./mfa.service');
const mailer = require('./mailer');
const { demoOtpCode } = require('./demoMode');
const { claimForUser } = require('./split.service');
const { deviceFingerprint } = require('../utils/crypto');
const { emitToUser } = require('../sockets/emitter');
const { ApiError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const { User, Account, Device, LoginAttempt, sequelize } = models;

const BCRYPT_ROUNDS = 12;
const FAILED_ATTEMPTS_TTL = 15 * 60;
const PENDING_LOGIN_TTL = 600;

function durationSeconds(value, fallbackSeconds) {
  const match = /^(\d+)([smhd])$/.exec(String(value || ''));
  if (!match) return fallbackSeconds;
  const multipliers = { s: 1, m: 60, h: 3600, d: 86400 };
  return Number(match[1]) * multipliers[match[2]];
}

const refreshTtlSeconds = durationSeconds(env.jwt.refreshTtl, 7 * 86400);

let dummyHash = null;
async function burnPasswordCheck(password) {
  if (!dummyHash) dummyHash = await bcrypt.hash('invalid-password-placeholder', BCRYPT_ROUNDS);
  await bcrypt.compare(password, dummyHash);
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    kyc_status: user.kyc_status,
    created_at: user.createdAt,
  };
}

function maskEmail(email) {
  const [name, domain] = String(email).split('@');
  const visible = name.slice(0, 2);
  return `${visible}${'*'.repeat(Math.max(name.length - 2, 2))}@${domain}`;
}

const failedKey = (userId) => `failed:${userId}`;

async function generateAccountNumber() {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = String(crypto.randomInt(100000000000, 999999999999));
    const exists = await Account.count({ where: { account_number: candidate } });
    if (!exists) return candidate;
  }
  throw new ApiError(500, 'Could not allocate an account number');
}

async function register({ name, email, password, phone }) {
  const existing = await User.findOne({ where: { email } });
  if (existing) throw new ApiError(409, 'Email is already registered');

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const accountNumber = await generateAccountNumber();

  const { user, account } = await sequelize.transaction(async (t) => {
    const createdUser = await User.create(
      { name, email, password_hash: passwordHash, phone: phone || null },
      { transaction: t }
    );
    const createdAccount = await Account.create(
      {
        user_id: createdUser.id,
        account_number: accountNumber,
        account_type: 'savings',
        balance: 0,
      },
      { transaction: t }
    );
    return { user: createdUser, account: createdAccount };
  });

  return {
    user: publicUser(user),
    account: {
      id: account.id,
      account_number: account.account_number,
      account_type: account.account_type,
      balance: account.balance,
    },
  };
}

async function flagSessionAnomaly(user, newSessionId, ctx) {
  const ids = await redis.smembers(`user_sessions:${user.id}`);
  for (const id of ids) {
    if (id === newSessionId) continue;
    const raw = await redis.get(`session:${id}`);
    if (!raw) {
      await redis.srem(`user_sessions:${user.id}`, id);
      continue;
    }
    let other;
    try {
      other = JSON.parse(raw);
    } catch {
      continue;
    }
    if (other.ip && ctx.ip && other.ip !== ctx.ip) {
      logger.warn(`Session anomaly for user ${user.id}: ${other.ip} -> ${ctx.ip}`);
      emitToUser(user.id, 'session:anomaly', {
        sessionId: id,
        newSessionId,
        ip: ctx.ip,
        at: new Date().toISOString(),
      });
    }
  }
}

async function createSession(user, ctx) {
  const sessionId = crypto.randomUUID();
  const session = {
    userId: user.id,
    ip: ctx.ip,
    userAgent: ctx.userAgent,
    fingerprint: ctx.fingerprint,
    createdAt: new Date().toISOString(),
  };
  await redis.setex(`session:${sessionId}`, refreshTtlSeconds, JSON.stringify(session));
  await redis.sadd(`user_sessions:${user.id}`, sessionId);
  await redis.expire(`user_sessions:${user.id}`, refreshTtlSeconds);
  await flagSessionAnomaly(user, sessionId, ctx);
  return sessionId;
}

async function issueTokens(user, sessionId) {
  const accessToken = jwt.sign(
    { sub: user.id, sid: sessionId, role: user.role },
    env.jwt.accessSecret,
    { expiresIn: env.jwt.accessTtl }
  );
  const refreshToken = crypto.randomBytes(48).toString('hex');
  await redis.setex(
    `refresh:${refreshToken}`,
    refreshTtlSeconds,
    JSON.stringify({ userId: user.id, sessionId })
  );
  await redis.sadd(`session_tokens:${sessionId}`, refreshToken);
  await redis.expire(`session_tokens:${sessionId}`, refreshTtlSeconds);
  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: 'Bearer',
    expires_in: env.jwt.accessTtl,
  };
}

async function login({ email, password }, ctx) {
  const user = await User.findOne({ where: { email } });
  if (!user) {
    await burnPasswordCheck(password);
    throw new ApiError(401, 'Invalid email or password');
  }

  const passwordOk = await bcrypt.compare(password, user.password_hash);
  if (!passwordOk) {
    const attempts = await redis.incr(failedKey(user.id));
    if (attempts === 1) await redis.expire(failedKey(user.id), FAILED_ATTEMPTS_TTL);
    await LoginAttempt.create({
      user_id: user.id,
      ip_address: ctx.ip,
      device_info: { userAgent: ctx.userAgent },
      risk_score: 0,
      status: 'failed',
    });
    throw new ApiError(401, 'Invalid email or password');
  }

  const fingerprint = ctx.fingerprint || deviceFingerprint(ctx.userAgent, ctx.ip);
  let device = await Device.findOne({
    where: { user_id: user.id, device_fingerprint: fingerprint },
  });
  const lastSuccess = await LoginAttempt.findOne({
    where: { user_id: user.id, status: 'success' },
    order: [['createdAt', 'DESC']],
  });
  const failedAttempts = Number(await redis.get(failedKey(user.id))) || 0;

  const risk = riskEngine.scoreLogin({
    deviceKnown: Boolean(device),
    ipChanged: Boolean(lastSuccess && lastSuccess.ip_address !== ctx.ip),
    failedAttempts,
  });

  if (device) {
    await device.update({ last_used_at: new Date() });
  } else {
    device = await Device.create({
      user_id: user.id,
      device_fingerprint: fingerprint,
      trusted: false,
      last_used_at: new Date(),
    });
  }

  if (risk.level === 'allow') {
    await redis.del(failedKey(user.id));
    try {
      await claimForUser(user);
    } catch (err) {
      logger.error(`Split claim failed: ${err.message}`);
    }
    const sessionId = await createSession(user, { ...ctx, fingerprint });
    const tokens = await issueTokens(user, sessionId);
    await LoginAttempt.create({
      user_id: user.id,
      ip_address: ctx.ip,
      device_info: { userAgent: ctx.userAgent, fingerprint },
      risk_score: risk.score,
      status: 'success',
    });
    return {
      status: 'logged_in',
      user: publicUser(user),
      device: { trusted: device.trusted },
      risk: { score: risk.score, reasons: risk.reasons },
      tokens,
    };
  }

  const mfaEnabled = Boolean(user.mfa_enabled);
  const demoCode = demoOtpCode(user);
  if (mfaEnabled) {
    await mfa.resetAttempts(user.id);
    if (demoCode) {
      logger.info(`Demo code available for MFA sign-in: ${user.email}`);
    } else if (risk.level === 'otp_alert') {
      try {
        await mailer.sendRiskAlertEmail(user, risk.score);
      } catch (err) {
        logger.error(`Risk alert email failed: ${err.message}`);
      }
    }
  } else {
    const code = demoCode ? await otp.setCode(user.id, demoCode) : await otp.issue(user.id);
    if (demoCode) {
      logger.info(`Demo verification code issued for ${user.email}`);
    } else {
      try {
        await mailer.sendOtpEmail(user, code);
      } catch (err) {
        logger.error(`OTP email failed: ${err.message}`);
      }
      if (risk.level === 'otp_alert') {
        try {
          await mailer.sendRiskAlertEmail(user, risk.score);
        } catch (err) {
          logger.error(`Risk alert email failed: ${err.message}`);
        }
      }
    }
  }
  await redis.setex(
    `pending:${user.id}`,
    PENDING_LOGIN_TTL,
    JSON.stringify({
      riskScore: risk.score,
      reasons: risk.reasons,
      level: risk.level,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
      fingerprint,
      method: mfaEnabled ? 'totp' : 'email',
    })
  );
  await LoginAttempt.create({
    user_id: user.id,
    ip_address: ctx.ip,
    device_info: { userAgent: ctx.userAgent, fingerprint, factor: mfaEnabled ? 'totp' : 'email' },
    risk_score: risk.score,
    status: 'otp_sent',
  });

  let message;
  if (mfaEnabled) {
    message = demoCode
      ? 'Use your authenticator app or the demo code shown on screen'
      : 'Enter the code from your authenticator app';
  } else {
    message = demoCode ? 'Demo verification code is shown on screen' : 'Verification code sent to your email';
  }

  return {
    status: 'otp_required',
    method: mfaEnabled ? 'totp' : 'email',
    message,
    email: maskEmail(user.email),
    risk: { score: risk.score, reasons: risk.reasons, level: risk.level },
    demo_otp: demoCode || null,
  };
}

async function verifyOtp({ email, code }, ctx) {
  const user = await User.findOne({ where: { email } });
  if (!user) throw new ApiError(401, 'Invalid verification request');

  const pendingRaw = await redis.get(`pending:${user.id}`);
  if (!pendingRaw) throw new ApiError(400, 'No pending sign-in. Please log in again.');
  const pending = JSON.parse(pendingRaw);

  if (pending.method === 'totp' && user.mfa_enabled) {
    const result = await mfa.verifyLogin(user, code, { demoCode: demoOtpCode(user) });
    if (!result.ok) {
      if (result.reason === 'too_many_attempts') {
        await redis.del(`pending:${user.id}`);
        await mfa.resetAttempts(user.id);
        throw new ApiError(429, 'Too many incorrect codes. Please log in again.');
      }
      if (result.reason === 'replayed') {
        throw new ApiError(401, 'This code was already used. Enter the next code from your app.');
      }
      throw new ApiError(401, 'Invalid verification code');
    }
  } else {
    const result = await otp.verify(user.id, code);
    if (!result.ok) {
      if (result.reason === 'expired') throw new ApiError(400, 'Code expired. Please log in again.');
      if (result.reason === 'too_many_attempts') {
        throw new ApiError(429, 'Too many incorrect codes. Please log in again.');
      }
      throw new ApiError(401, 'Invalid verification code');
    }
  }

  const fingerprint = pending.fingerprint || deviceFingerprint(ctx.userAgent, ctx.ip);
  let device = await Device.findOne({
    where: { user_id: user.id, device_fingerprint: fingerprint },
  });
  if (device) {
    await device.update({ trusted: true, last_used_at: new Date() });
  } else {
    device = await Device.create({
      user_id: user.id,
      device_fingerprint: fingerprint,
      trusted: true,
      last_used_at: new Date(),
    });
  }

  try {
    await claimForUser(user);
  } catch (err) {
    logger.error(`Split claim failed: ${err.message}`);
  }

  const sessionId = await createSession(user, { ip: ctx.ip, userAgent: ctx.userAgent, fingerprint });
  const tokens = await issueTokens(user, sessionId);
  await redis.del(`pending:${user.id}`);
  await redis.del(failedKey(user.id));
  await LoginAttempt.create({
    user_id: user.id,
    ip_address: ctx.ip,
    device_info: { userAgent: ctx.userAgent, fingerprint },
    risk_score: pending.riskScore || 0,
    status: 'success',
  });

  return {
    status: 'logged_in',
    user: publicUser(user),
    device: { trusted: true },
    risk: { score: pending.riskScore || 0, reasons: pending.reasons || [] },
    tokens,
  };
}

async function refresh({ refreshToken }) {
  const raw = await redis.get(`refresh:${refreshToken}`);
  if (!raw) throw new ApiError(401, 'Invalid refresh token');

  const { userId, sessionId } = JSON.parse(raw);
  const sessionRaw = await redis.get(`session:${sessionId}`);
  if (!sessionRaw) {
    await redis.del(`refresh:${refreshToken}`);
    throw new ApiError(401, 'Session expired. Please sign in again.');
  }

  const user = await User.findByPk(userId);
  if (!user) throw new ApiError(401, 'Account not found');

  await redis.del(`refresh:${refreshToken}`);
  await redis.srem(`session_tokens:${sessionId}`, refreshToken);
  const tokens = await issueTokens(user, sessionId);
  return { tokens, user: publicUser(user) };
}

async function logout({ sessionId, userId }) {
  const tokens = await redis.smembers(`session_tokens:${sessionId}`);
  for (const token of tokens) await redis.del(`refresh:${token}`);
  await redis.del(`session_tokens:${sessionId}`);
  await redis.del(`session:${sessionId}`);
  await redis.srem(`user_sessions:${userId}`, sessionId);
}

async function listDevices({ userId, fingerprint }) {
  const devices = await Device.findAll({
    where: { user_id: userId },
    order: [['last_used_at', 'DESC']],
  });
  return devices.map((device) => ({
    id: device.id,
    trusted: device.trusted,
    current: device.device_fingerprint === fingerprint,
    fingerprint_preview: `${device.device_fingerprint.slice(0, 8)}…`,
    last_used_at: device.last_used_at,
    created_at: device.createdAt,
  }));
}

async function removeDevice({ userId, deviceId }) {
  if (!/^[0-9a-f-]{36}$/i.test(String(deviceId))) throw new ApiError(404, 'Device not found');
  const deleted = await Device.destroy({ where: { id: deviceId, user_id: userId } });
  if (!deleted) throw new ApiError(404, 'Device not found');
}

module.exports = {
  register,
  login,
  verifyOtp,
  refresh,
  logout,
  listDevices,
  removeDevice,
  publicUser,
};
