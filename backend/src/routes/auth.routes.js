const router = require('express').Router();
const controller = require('../controllers/auth.controller');
const { requireAuth } = require('../middleware/auth');
const { loginLimiter, otpLimiter } = require('../middleware/rateLimiter');
const { schemas, validate } = require('../utils/validators');

router.post('/register', validate(schemas.register), controller.register);
router.post('/login', loginLimiter, validate(schemas.login), controller.login);
router.post('/verify-otp', otpLimiter, validate(schemas.verifyOtp), controller.verifyOtp);
router.post('/refresh-token', validate(schemas.refreshToken), controller.refreshToken);
router.post('/logout', requireAuth, controller.logout);
router.get('/devices', requireAuth, controller.devices);
router.delete('/devices/:id', requireAuth, controller.removeDevice);
router.get('/mfa/status', requireAuth, controller.mfaStatus);
router.post('/mfa/setup', requireAuth, controller.mfaSetup);
router.post('/mfa/enable', requireAuth, otpLimiter, validate(schemas.mfaCode), controller.mfaEnable);
router.post('/mfa/disable', requireAuth, otpLimiter, validate(schemas.mfaCode), controller.mfaDisable);

module.exports = router;
