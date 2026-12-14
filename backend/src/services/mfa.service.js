const crypto = require('crypto');
const { authenticator } = require('otplib');
const QRCode = require('qrcode');

const models = require('../models');
const { redis } = require('../config/redis');
const { env } = require('../config/env');
const { sha256 } = require('../utils/crypto');
const mfaCrypto = require('../utils/mfaCrypto');
const { ApiError } = require('../middleware/errorHandler');

const { User, MfaRecoveryCode, sequelize } = models;

const ISSUER = 'BFSI Ledger';
const RECOVERY_CODE_COUNT = 8;
const MAX_TRIES = 5;
const TRIES_TTL = 600;
const REPLAY_TTL = 90;

authenticator.options = { window: 1, step: 30 };

const triesKey = (userId) => `mfa_tries:${userId}`;
const usedKey = (userId, token) => `mfa_used:${userId}:${token}`;

function normalizeRecoveryCode(code) {
  return String(code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

function generateRecoveryCode() {
  const raw = crypto.randomBytes(5).toString('hex').toUpperCase();
  return `${raw.slice(0, 5)}-${raw.slice(5)}`;
}

function hashRecoveryCode(userId, code) {
  return sha256(`${userId}:${normalizeRecoveryCode(code)}:${env.jwt.accessSecret}`);
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isTotpFormat(code) {
  return /^\d{6}$/.test(String(code || '').trim());
}

function checkTotp(secret, token) {
  try {
    return authenticator.check(String(token).trim(), secret);
  } catch {
    return false;
  }
}

async function getUser(userId) {
  const user = await User.findByPk(userId);
  if (!user) throw new ApiError(404, 'Account not found');
  return user;
}

async function resetAttempts(userId) {
  await redis.del(triesKey(userId));
}

async function recordFailure(userId) {
  const next = await redis.incr(triesKey(userId));
  if (next === 1) await redis.expire(triesKey(userId), TRIES_TTL);
  return next;
}

async function consumeRecoveryCode(userId, code) {
  const normalized = normalizeRecoveryCode(code);
  if (normalized.length < 8 || normalized.length > 20) return false;
  const record = await MfaRecoveryCode.findOne({
    where: { user_id: userId, code_hash: hashRecoveryCode(userId, normalized), used_at: null },
  });
  if (!record) return false;
  await record.update({ used_at: new Date() });
  return true;
}

async function status(userId) {
  const user = await getUser(userId);
  const recovery_codes_remaining = user.mfa_enabled
    ? await MfaRecoveryCode.count({ where: { user_id: userId, used_at: null } })
    : 0;
  return { enabled: Boolean(user.mfa_enabled), recovery_codes_remaining };
}

async function setup(userId) {
  const user = await getUser(userId);
  if (user.mfa_enabled) throw new ApiError(409, 'Two-factor authentication is already enabled');
  const secret = authenticator.generateSecret();
  await user.update({ mfa_secret: mfaCrypto.encrypt(secret) });
  const otpauth_uri = authenticator.keyuri(user.email, ISSUER, secret);
  const qr_data_url = await QRCode.toDataURL(otpauth_uri, { width: 220, margin: 1 });
  return { secret, otpauth_uri, qr_data_url };
}

async function enable(userId, code) {
  const user = await getUser(userId);
  if (user.mfa_enabled) throw new ApiError(409, 'Two-factor authentication is already enabled');
  if (!user.mfa_secret) throw new ApiError(400, 'Start authenticator setup first');

  let secret;
  try {
    secret = mfaCrypto.decrypt(user.mfa_secret);
  } catch {
    throw new ApiError(400, 'Authenticator setup expired. Start setup again.');
  }
  if (!checkTotp(secret, code)) {
    throw new ApiError(400, 'Invalid authenticator code. Check your phone clock and try again.');
  }

  const recoveryCodes = Array.from({ length: RECOVERY_CODE_COUNT }, () => generateRecoveryCode());
  await sequelize.transaction(async (transaction) => {
    await user.update({ mfa_enabled: true }, { transaction });
    await MfaRecoveryCode.destroy({ where: { user_id: user.id }, transaction });
    await MfaRecoveryCode.bulkCreate(
      recoveryCodes.map((recoveryCode) => ({
        user_id: user.id,
        code_hash: hashRecoveryCode(user.id, recoveryCode),
      })),
      { transaction }
    );
  });
  await resetAttempts(user.id);
  return { enabled: true, recovery_codes: recoveryCodes };
}

async function disable(userId, code) {
  const user = await getUser(userId);
  if (!user.mfa_enabled) throw new ApiError(409, 'Two-factor authentication is not enabled');

  let matched = false;
  if (isTotpFormat(code) && user.mfa_secret) {
    let secret = null;
    try {
      secret = mfaCrypto.decrypt(user.mfa_secret);
    } catch {
      secret = null;
    }
    matched = Boolean(secret && checkTotp(secret, code));
  } else {
    matched = await consumeRecoveryCode(user.id, code);
  }
  if (!matched) throw new ApiError(401, 'Invalid authenticator or recovery code');

  await sequelize.transaction(async (transaction) => {
    await user.update({ mfa_enabled: false, mfa_secret: null }, { transaction });
    await MfaRecoveryCode.destroy({ where: { user_id: user.id }, transaction });
  });
  await resetAttempts(user.id);
  return { enabled: false };
}

async function verifyLogin(user, code, { demoCode } = {}) {
  const trimmed = String(code || '').trim();
  const tries = Number(await redis.get(triesKey(user.id))) || 0;
  if (tries >= MAX_TRIES) return { ok: false, reason: 'too_many_attempts' };

  if (demoCode && safeEqual(trimmed, demoCode)) {
    await resetAttempts(user.id);
    return { ok: true, factor: 'demo' };
  }

  if (user.mfa_enabled && isTotpFormat(trimmed) && user.mfa_secret) {
    let secret = null;
    try {
      secret = mfaCrypto.decrypt(user.mfa_secret);
    } catch {
      secret = null;
    }
    if (secret && checkTotp(secret, trimmed)) {
      if (await redis.exists(usedKey(user.id, trimmed))) {
        return { ok: false, reason: 'replayed' };
      }
      await redis.setex(usedKey(user.id, trimmed), REPLAY_TTL, '1');
      await resetAttempts(user.id);
      return { ok: true, factor: 'totp' };
    }
  }

  if (!isTotpFormat(trimmed) && (await consumeRecoveryCode(user.id, trimmed))) {
    await resetAttempts(user.id);
    return { ok: true, factor: 'recovery' };
  }

  const attempts = await recordFailure(user.id);
  if (attempts >= MAX_TRIES) return { ok: false, reason: 'too_many_attempts' };
  return { ok: false, reason: 'invalid' };
}

module.exports = {
  status,
  setup,
  enable,
  disable,
  verifyLogin,
  resetAttempts,
  normalizeRecoveryCode,
  generateRecoveryCode,
  hashRecoveryCode,
  isTotpFormat,
  MAX_TRIES,
};
