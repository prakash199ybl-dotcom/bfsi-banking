const test = require('node:test');
const assert = require('node:assert/strict');
const { demoOtpCode } = require('../src/services/demoMode');

const smtpOn = { demoOtp: '123456', smtp: { host: 'smtp.example.com' } };
const smtpOff = { demoOtp: '123456', smtp: { host: '' } };

test('demo otp: demo accounts use the fixed code even with SMTP configured', () => {
  assert.equal(demoOtpCode({ email: 'prakash@demo.in' }, smtpOn), '123456');
  assert.equal(demoOtpCode({ email: 'Riya@DEMO.IN' }, smtpOn), '123456');
});

test('demo otp: real accounts get random codes when SMTP is configured', () => {
  assert.equal(demoOtpCode({ email: 'new@example.com' }, smtpOn), null);
});

test('demo otp: without SMTP everyone uses the fixed code', () => {
  assert.equal(demoOtpCode({ email: 'new@example.com' }, smtpOff), '123456');
});

test('demo otp: unset DEMO_OTP keeps random codes', () => {
  assert.equal(demoOtpCode({ email: 'prakash@demo.in' }, { demoOtp: '', smtp: { host: '' } }), null);
});
