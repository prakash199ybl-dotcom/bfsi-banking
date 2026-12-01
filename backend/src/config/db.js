const { Sequelize } = require('sequelize');
const { env } = require('./env');
const logger = require('../utils/logger');

const logSql = process.env.SQL_LOG === 'true';

const sequelize = new Sequelize(env.db.name, env.db.user, env.db.password, {
  host: env.db.host,
  port: env.db.port,
  dialect: 'postgres',
  logging: logSql ? (sql) => logger.debug(sql) : false,
  dialectOptions: env.db.ssl ? { ssl: { require: true, rejectUnauthorized: false } } : undefined,
  define: {
    underscored: true,
    timestamps: true,
  },
  pool: { max: 10, min: 0, acquire: 30000, idle: 10000 },
});

module.exports = sequelize;
