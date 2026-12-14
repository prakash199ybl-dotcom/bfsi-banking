const authService = require('../services/auth.service');
const mfaService = require('../services/mfa.service');
const { deviceFingerprint } = require('../utils/crypto');

function requestContext(req) {
  const userAgent = req.headers['user-agent'] || '';
  return {
    ip: req.ip,
    userAgent,
    fingerprint: deviceFingerprint(userAgent, req.ip),
  };
}

async function register(req, res, next) {
  try {
    const result = await authService.register(req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const result = await authService.login(req.body, requestContext(req));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function verifyOtp(req, res, next) {
  try {
    const result = await authService.verifyOtp(req.body, requestContext(req));
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function refreshToken(req, res, next) {
  try {
    const result = await authService.refresh({ refreshToken: req.body.refresh_token });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    await authService.logout({ sessionId: req.user.sessionId, userId: req.user.id });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

async function devices(req, res, next) {
  try {
    const list = await authService.listDevices({
      userId: req.user.id,
      fingerprint: requestContext(req).fingerprint,
    });
    res.json({ devices: list });
  } catch (err) {
    next(err);
  }
}

async function removeDevice(req, res, next) {
  try {
    await authService.removeDevice({ userId: req.user.id, deviceId: req.params.id });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

async function mfaStatus(req, res, next) {
  try {
    res.json(await mfaService.status(req.user.id));
  } catch (err) {
    next(err);
  }
}

async function mfaSetup(req, res, next) {
  try {
    res.json(await mfaService.setup(req.user.id));
  } catch (err) {
    next(err);
  }
}

async function mfaEnable(req, res, next) {
  try {
    res.json(await mfaService.enable(req.user.id, req.body.code));
  } catch (err) {
    next(err);
  }
}

async function mfaDisable(req, res, next) {
  try {
    res.json(await mfaService.disable(req.user.id, req.body.code));
  } catch (err) {
    next(err);
  }
}

module.exports = {
  register,
  login,
  verifyOtp,
  refreshToken,
  logout,
  devices,
  removeDevice,
  mfaStatus,
  mfaSetup,
  mfaEnable,
  mfaDisable,
};
