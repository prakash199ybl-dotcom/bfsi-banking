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

module.exports = router;
