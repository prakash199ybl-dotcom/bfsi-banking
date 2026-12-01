const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const { redis } = require('../config/redis');
const { env } = require('../config/env');
const logger = require('../utils/logger');

function initSocket(server) {
  const io = new Server(server, {
    cors: { origin: env.corsOrigin, credentials: true },
  });

  io.use(async (socket, next) => {
    try {
      const token = (socket.handshake.auth && socket.handshake.auth.token) || socket.handshake.query.token;
      if (!token) return next(new Error('Authentication required'));

      let payload;
      try {
        payload = jwt.verify(token, env.jwt.accessSecret);
      } catch {
        return next(new Error('Invalid or expired token'));
      }

      const session = await redis.get(`session:${payload.sid}`);
      if (!session) return next(new Error('Session expired'));

      socket.data.userId = payload.sub;
      socket.data.role = payload.role;
      return next();
    } catch (err) {
      return next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.userId}`);
    logger.info(`Socket connected: user=${socket.data.userId} sock=${socket.id}`);
    socket.emit('connected', { userId: socket.data.userId });
    socket.on('disconnect', () => logger.debug(`Socket disconnected: ${socket.id}`));
  });

  return io;
}

module.exports = { initSocket };
