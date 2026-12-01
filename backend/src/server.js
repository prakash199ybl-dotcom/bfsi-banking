const http = require('http');
const app = require('./app');
const { env } = require('./config/env');
const logger = require('./utils/logger');
const sequelize = require('./config/db');
const { closeRedis } = require('./config/redis');
const { initSocket } = require('./sockets');
const { setIO } = require('./sockets/emitter');
const { startScheduler, stopScheduler } = require('./services/scheduled.service');

require('./models');

async function start() {
  try {
    await sequelize.authenticate();
    logger.info('Postgres connected');
  } catch (err) {
    logger.error(`Postgres connection failed: ${err.message}`);
    process.exit(1);
  }

  if (env.nodeEnv !== 'production') {
    await sequelize.sync({ alter: true });
    const tables = await sequelize.getQueryInterface().showAllTables();
    logger.info(`Models synced. Tables: ${tables.join(', ')}`);
  }

  const server = http.createServer(app);
  const io = initSocket(server);
  setIO(io);
  await new Promise((resolve) => server.listen(env.port, resolve));
  logger.info(`API listening on http://localhost:${env.port}/api/health`);
  startScheduler();

  let closing = false;
  const shutdown = async (signal) => {
    if (closing) return;
    closing = true;
    logger.info(`${signal} received — shutting down`);
    stopScheduler();
    io.close();
    server.close();
    await closeRedis();
    await sequelize.close();
    process.exit(0);
  };

  ['SIGINT', 'SIGTERM'].forEach((signal) => {
    process.on(signal, () => shutdown(signal));
  });
}

process.on('unhandledRejection', (reason) => {
  logger.error(`Unhandled rejection: ${reason && reason.stack ? reason.stack : reason}`);
});

start().catch((err) => {
  logger.error(`Startup failed: ${err.message}`);
  process.exit(1);
});
