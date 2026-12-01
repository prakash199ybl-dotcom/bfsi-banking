const crypto = require('crypto');
const { env } = require('../config/env');

const UUID_PATTERN = /^[0-9a-f-]{36}$/i;
const SECRET = env.jwt.accessSecret || 'dev-share-secret';

function signature(shareId) {
  return crypto.createHmac('sha256', SECRET).update(String(shareId)).digest('hex');
}

function signShare(shareId) {
  return `${shareId}.${signature(shareId)}`;
}

function verifyShareToken(token) {
  const raw = String(token || '');
  const dot = raw.lastIndexOf('.');
  if (dot < 0) return null;
  const shareId = raw.slice(0, dot);
  const sig = raw.slice(dot + 1);
  if (!UUID_PATTERN.test(shareId) || !/^[0-9a-f]{64}$/i.test(sig)) return null;
  const expected = signature(shareId);
  if (!crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expected, 'hex'))) return null;
  return shareId;
}

module.exports = { signShare, verifyShareToken };
