const { env } = require('./env');
const logger = require('../utils/logger');

class MemoryStore {
  constructor() {
    this.data = new Map();
    const sweeper = setInterval(() => {
      const now = Date.now();
      for (const [key, entry] of this.data) {
        if (entry.expiresAt && entry.expiresAt <= now) this.data.delete(key);
      }
    }, 60000);
    sweeper.unref();
  }

  _live(key) {
    const entry = this.data.get(key);
    if (!entry) return null;
    if (entry.expiresAt && entry.expiresAt <= Date.now()) {
      this.data.delete(key);
      return null;
    }
    return entry;
  }

  _put(key, value, ttlSeconds = null) {
    this.data.set(key, {
      value,
      expiresAt: ttlSeconds ? Date.now() + Number(ttlSeconds) * 1000 : null,
    });
    return 'OK';
  }

  async get(key) {
    const entry = this._live(key);
    if (!entry || entry.value instanceof Set) return null;
    return entry.value;
  }

  async set(key, value, ...args) {
    let ttl = null;
    const unit = args[0] ? String(args[0]).toUpperCase() : '';
    if (unit === 'EX') ttl = Number(args[1]);
    if (unit === 'PX') ttl = Number(args[1]) / 1000;
    return this._put(key, String(value), ttl);
  }

  async setex(key, seconds, value) {
    return this._put(key, String(value), seconds);
  }

  async del(...keys) {
    let removed = 0;
    for (const key of keys) if (this.data.delete(key)) removed += 1;
    return removed;
  }

  async exists(key) {
    return this._live(key) ? 1 : 0;
  }

  async incr(key) {
    const entry = this._live(key);
    const current = entry && !(entry.value instanceof Set) ? Number(entry.value) || 0 : 0;
    const next = current + 1;
    this.data.set(key, { value: String(next), expiresAt: entry ? entry.expiresAt : null });
    return next;
  }

  async expire(key, seconds) {
    const entry = this._live(key);
    if (!entry) return 0;
    entry.expiresAt = Date.now() + Number(seconds) * 1000;
    return 1;
  }

  async ttl(key) {
    const entry = this._live(key);
    if (!entry) return -2;
    if (!entry.expiresAt) return -1;
    return Math.max(0, Math.ceil((entry.expiresAt - Date.now()) / 1000));
  }

  async sadd(key, ...members) {
    const entry = this._live(key);
    let set;
    if (entry && entry.value instanceof Set) {
      set = entry.value;
    } else {
      set = new Set();
      this.data.set(key, { value: set, expiresAt: entry ? entry.expiresAt : null });
    }
    let added = 0;
    for (const member of members) {
      const value = String(member);
      if (!set.has(value)) {
        set.add(value);
        added += 1;
      }
    }
    return added;
  }

  async srem(key, ...members) {
    const entry = this._live(key);
    if (!entry || !(entry.value instanceof Set)) return 0;
    let removed = 0;
    for (const member of members) if (entry.value.delete(String(member))) removed += 1;
    return removed;
  }

  async smembers(key) {
    const entry = this._live(key);
    if (!entry || !(entry.value instanceof Set)) return [];
    return Array.from(entry.value);
  }

  async ping() {
    return 'PONG';
  }

  async quit() {
    this.data.clear();
    return 'OK';
  }
}

const isRedis = Boolean(env.redisUrl);

let redis;
if (isRedis) {
  const Redis = require('ioredis');
  redis = new Redis(env.redisUrl, { maxRetriesPerRequest: 2 });
  redis.on('connect', () => logger.info('Redis connected'));
  redis.on('error', (err) => logger.warn(`Redis error: ${err.message}`));
} else {
  redis = new MemoryStore();
  logger.info('REDIS_URL is empty — using in-memory store (development only)');
}

async function closeRedis() {
  try {
    await redis.quit();
  } catch {
    // already closed
  }
}

module.exports = { redis, isRedis, closeRedis };
