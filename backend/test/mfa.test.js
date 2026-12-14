const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { authenticator } = require('otplib');
const mfaCrypto = require('../src/utils/mfaCrypto');
const { env } = require('../src/config/env');
const mfa = require('../src/services/mfa.service');

env.mfaEncryptionKey = 'test-mfa-key';
if (!env.jwt.accessSecret) env.jwt.accessSecret = 'test-access-secret';

function fakeUser(secret) {
  return {
    id: crypto.randomUUID(),
    mfa_enabled: true,
    mfa_secret: mfaCrypto.encrypt(secret),
  };
}

test('mfa secret encrypts, decrypts and rejects tampering', () => {
  const secret = authenticator.generateSecret();
  const payload = mfaCrypto.encrypt(secret);
  assert.notEqual(payload, secret);
  assert.ok(!payload.includes(secret));
  assert.equal(mfaCrypto.decrypt(payload), secret);

  const parts = payload.split(':');
  const tag = Buffer.from(parts[2], 'base64');
  tag[0] ^= 0xff;
  const tampered = [parts[0], parts[1], tag.toString('base64'), parts[3]].join(':');
  assert.throws(() => mfaCrypto.decrypt(tampered));
  assert.throws(() => mfaCrypto.decrypt('not-a-payload'));
});

test('recovery codes have expected format and normalize consistently', () => {
  const code = mfa.generateRecoveryCode();
  assert.match(code, /^[0-9A-F]{5}-[0-9A-F]{5}$/);

  const userId = crypto.randomUUID();
  assert.equal(mfa.normalizeRecoveryCode(code.toLowerCase()), mfa.normalizeRecoveryCode(code));
  assert.equal(
    mfa.hashRecoveryCode(userId, code),
    mfa.hashRecoveryCode(userId, code.replace('-', '').toLowerCase())
  );
  assert.notEqual(mfa.hashRecoveryCode(userId, code), mfa.hashRecoveryCode(crypto.randomUUID(), code));
});

test('totp login code verifies once then blocks replay', async () => {
  const secret = authenticator.generateSecret();
  const user = fakeUser(secret);
  const token = authenticator.generate(secret);

  const first = await mfa.verifyLogin(user, token, { demoCode: null });
  assert.deepEqual(first, { ok: true, factor: 'totp' });

  const second = await mfa.verifyLogin(user, token, { demoCode: null });
  assert.equal(second.ok, false);
  assert.equal(second.reason, 'replayed');
});

test('wrong authenticator codes lock the pending sign-in after max tries', async () => {
  const secret = authenticator.generateSecret();
  const user = fakeUser(secret);
  const current = authenticator.generate(secret);
  const wrong = current === '999999' ? '999998' : '999999';

  for (let i = 0; i < mfa.MAX_TRIES - 1; i += 1) {
    const result = await mfa.verifyLogin(user, wrong, { demoCode: null });
    assert.equal(result.ok, false);
    assert.equal(result.reason, 'invalid');
  }
  const locked = await mfa.verifyLogin(user, wrong, { demoCode: null });
  assert.equal(locked.ok, false);
  assert.equal(locked.reason, 'too_many_attempts');

  await mfa.resetAttempts(user.id);
  const afterReset = await mfa.verifyLogin(user, authenticator.generate(secret), { demoCode: null });
  assert.equal(afterReset.ok, true);
});

test('demo code is accepted when provided and rejected otherwise', async () => {
  const secret = authenticator.generateSecret();
  const user = fakeUser(secret);

  const accepted = await mfa.verifyLogin(user, '123456', { demoCode: '123456' });
  assert.deepEqual(accepted, { ok: true, factor: 'demo' });

  const current = authenticator.generate(secret);
  if (current !== '123456') {
    const rejected = await mfa.verifyLogin(user, '123456', { demoCode: null });
    assert.equal(rejected.ok, false);
    assert.equal(rejected.reason, 'invalid');
  }
});
