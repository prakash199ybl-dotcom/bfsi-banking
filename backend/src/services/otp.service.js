const crypto = require('crypto');
const { redis } = require('../config/redis');
const { env } = require('../config/env');
const { sha256 } = require('../utils/crypto');

const MAX_TRIES = 5;

const otpKey = (scope, userId) => `otp:${scope}:${userId}`;
const triesKey = (scope, userId) => `otp_tries:${scope}:${userId}`;
const hashOtp = (userId, code) => sha256(`${userId}:${code}:${env.jwt.accessSecret}`);

function safeEqual(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function setCode(userId, code, scope = 'login') {
  await redis.setex(otpKey(scope, userId), env.otpTtlSeconds, hashOtp(userId, code));
  await redis.del(triesKey(scope, userId));
  return code;
}

async function issue(userId, scope = 'login') {
  return setCode(userId, String(crypto.randomInt(0, 1000000)).padStart(6, '0'), scope);
}

async function verify(userId, code, scope = 'login') {
  const tries = Number(await redis.get(triesKey(scope, userId))) || 0;
  if (tries >= MAX_TRIES) {
    await redis.del(otpKey(scope, userId));
    return { ok: false, reason: 'too_many_attempts' };
  }

  const stored = await redis.get(otpKey(scope, userId));
  if (!stored) return { ok: false, reason: 'expired' };

  if (!safeEqual(stored, hashOtp(userId, String(code).trim()))) {
    const next = await redis.incr(triesKey(scope, userId));
    if (next === 1) await redis.expire(triesKey(scope, userId), env.otpTtlSeconds);
    return { ok: false, reason: 'invalid' };
  }

  await redis.del(otpKey(scope, userId));
  await redis.del(triesKey(scope, userId));
  return { ok: true };
}

module.exports = { issue, setCode, verify, MAX_TRIES };
