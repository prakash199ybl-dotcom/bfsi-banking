const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { signShare, verifyShareToken } = require('../src/utils/shareToken');
const { splitEqually } = require('../src/utils/money');

const shareId = crypto.randomUUID();

test('share token: signs and verifies an id', () => {
  const token = signShare(shareId);
  assert.ok(token.startsWith(`${shareId}.`));
  assert.equal(verifyShareToken(token), shareId);
});

test('share token: rejects tampering and garbage', () => {
  const token = signShare(shareId);
  assert.equal(verifyShareToken(token.replace(/.$/, 'f')), null);
  assert.equal(verifyShareToken(`${crypto.randomUUID()}.${'a'.repeat(64)}`), null);
  assert.equal(verifyShareToken(''), null);
  assert.equal(verifyShareToken('not-a-token'), null);
});

test('share token: different ids get different signatures', () => {
  assert.notEqual(signShare(crypto.randomUUID()), signShare(crypto.randomUUID()));
});

test('equal split: 2000 among 3 uses one-paisa adjustment', () => {
  assert.deepEqual(splitEqually(2000, 3), [666.67, 666.67, 666.66]);
});

test('equal split: 100 among 3', () => {
  assert.deepEqual(splitEqually(100, 3), [33.34, 33.33, 33.33]);
});

test('equal split: exact divisions stay clean', () => {
  assert.deepEqual(splitEqually(1000, 4), [250, 250, 250, 250]);
  assert.deepEqual(splitEqually(2000, 1), [2000]);
});

test('equal split: invalid parts return empty', () => {
  assert.deepEqual(splitEqually(500, 0), []);
  assert.deepEqual(splitEqually(500, 2.5), []);
});
