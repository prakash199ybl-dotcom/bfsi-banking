const jwt = require('jsonwebtoken');
const { redis } = require('../config/redis');
const { env } = require('../config/env');
const { ApiError } = require('./errorHandler');

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) throw new ApiError(401, 'Authentication required');

    let payload;
    try {
      payload = jwt.verify(token, env.jwt.accessSecret);
    } catch {
      throw new ApiError(401, 'Invalid or expired token');
    }

    const session = await redis.get(`session:${payload.sid}`);
    if (!session) throw new ApiError(401, 'Session expired. Please sign in again.');

    req.user = { id: payload.sub, sessionId: payload.sid, role: payload.role };
    next();
  } catch (err) {
    next(err);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ApiError(403, 'You do not have access to this resource'));
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole };
