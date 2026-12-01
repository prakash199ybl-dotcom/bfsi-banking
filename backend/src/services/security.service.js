const models = require('../models');
const { redis } = require('../config/redis');
const { deviceFingerprint } = require('../utils/crypto');

const { Device, LoginAttempt } = models;

function summarizeAttempt(attempt) {
  const info = attempt.device_info || {};
  return {
    id: attempt.id,
    status: attempt.status,
    risk_score: attempt.risk_score,
    ip_address: attempt.ip_address,
    device: typeof info.userAgent === 'string' ? info.userAgent.slice(0, 80) : null,
    created_at: attempt.createdAt,
  };
}

async function overview(userId, ctx = {}) {
  const fingerprint = deviceFingerprint(ctx.userAgent || '', ctx.ip || '');

  const [attempts, devices, sessionIds] = await Promise.all([
    LoginAttempt.findAll({ where: { user_id: userId }, order: [['createdAt', 'DESC']], limit: 10 }),
    Device.findAll({ where: { user_id: userId }, order: [['last_used_at', 'DESC']] }),
    redis.smembers(`user_sessions:${userId}`),
  ]);

  return {
    recent_activity: attempts.map(summarizeAttempt),
    devices: devices.map((device) => ({
      id: device.id,
      trusted: device.trusted,
      current: device.device_fingerprint === fingerprint,
      fingerprint_preview: `${device.device_fingerprint.slice(0, 8)}…`,
      last_used_at: device.last_used_at,
      created_at: device.createdAt,
    })),
    active_sessions: sessionIds.length,
  };
}

async function revokeOtherSessions(userId, keepSessionId) {
  const sessionIds = await redis.smembers(`user_sessions:${userId}`);
  let revoked = 0;

  for (const sessionId of sessionIds) {
    if (sessionId === keepSessionId) continue;

    const refreshTokens = await redis.smembers(`session_tokens:${sessionId}`);
    for (const token of refreshTokens) await redis.del(`refresh:${token}`);

    await redis.del(`session:${sessionId}`);
    await redis.del(`session_tokens:${sessionId}`);
    await redis.srem(`user_sessions:${userId}`, sessionId);
    revoked += 1;
  }

  return revoked;
}

module.exports = { overview, revokeOtherSessions };
