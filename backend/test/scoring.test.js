const test = require('node:test');
const assert = require('node:assert/strict');

const risk = require('../src/services/riskEngine');
const fraud = require('../src/services/fraud.service');

const atHour = (hour) => new Date(2026, 0, 15, hour, 30, 0, 0);

test('login risk: known device in working hours is allowed', () => {
  const result = risk.scoreLogin({ deviceKnown: true, ipChanged: false, date: atHour(14) });
  assert.equal(result.score, 0);
  assert.equal(result.level, 'allow');
  assert.deepEqual(result.reasons, []);
});

test('login risk: unknown device reaches the OTP band', () => {
  const result = risk.scoreLogin({ deviceKnown: false, ipChanged: false, date: atHour(14) });
  assert.equal(result.score, risk.WEIGHTS.unknownDevice);
  assert.equal(result.level, 'otp');
  assert.equal(result.reasons[0].code, 'unknown_device');
});

test('login risk: unknown device plus IP change triggers alert-level OTP', () => {
  const result = risk.scoreLogin({ deviceKnown: false, ipChanged: true, date: atHour(14) });
  assert.equal(result.score, 70);
  assert.equal(result.level, 'otp_alert');
});

test('login risk: failed attempts accumulate and cap at 30', () => {
  const partial = risk.scoreLogin({ deviceKnown: true, ipChanged: false, failedAttempts: 2, date: atHour(14) });
  assert.equal(partial.score, 20);

  const capped = risk.scoreLogin({ deviceKnown: true, ipChanged: false, failedAttempts: 9, date: atHour(14) });
  assert.equal(capped.score, risk.WEIGHTS.failedAttemptMax);
});

test('login risk: unusual hour adds 15 and total is capped at 100', () => {
  const night = risk.scoreLogin({ deviceKnown: false, ipChanged: true, failedAttempts: 3, date: atHour(2) });
  assert.equal(night.score, 100);
  assert.equal(night.level, 'otp_alert');
  assert.ok(night.reasons.some((reason) => reason.code === 'unusual_hour'));
});

test('login risk: decide boundaries stay stable', () => {
  assert.equal(risk.decide(30), 'allow');
  assert.equal(risk.decide(31), 'otp');
  assert.equal(risk.decide(60), 'otp');
  assert.equal(risk.decide(61), 'otp_alert');
});

test('unusual hours: login uses 12am-5am, transfer uses 12am-6am', () => {
  assert.equal(risk.isUnusualHour(atHour(0)), true);
  assert.equal(risk.isUnusualHour(atHour(4)), true);
  assert.equal(risk.isUnusualHour(atHour(5)), false);

  assert.equal(fraud.isUnusualHour(atHour(5)), true);
  assert.equal(fraud.isUnusualHour(atHour(6)), false);
});

test('fraud: decision bands cover allow, confirm and block', () => {
  assert.equal(fraud.decide(0), 'allow');
  assert.equal(fraud.decide(39), 'allow');
  assert.equal(fraud.decide(40), 'confirm');
  assert.equal(fraud.decide(69), 'confirm');
  assert.equal(fraud.decide(70), 'block');
  assert.equal(fraud.decide(100), 'block');
});
