const crypto = require('crypto');

function ipSubnet(ip) {
  if (!ip) return 'unknown';
  const clean = String(ip).replace(/^::ffff:/, '');
  if (clean.includes(':')) return clean.split(':').slice(0, 4).join(':');
  const parts = clean.split('.');
  return parts.length === 4 ? parts.slice(0, 3).join('.') : clean;
}

function deviceFingerprint(userAgent = '', ip = '') {
  return crypto.createHash('sha256').update(`${userAgent}|${ipSubnet(ip)}`).digest('hex');
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

module.exports = { deviceFingerprint, ipSubnet, sha256 };
