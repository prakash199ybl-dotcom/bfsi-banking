const router = require('express').Router();
const { requireAuth, requireRole } = require('../middleware/auth');

router.use('/auth', require('./auth.routes'));
router.use('/splits/public', require('./publicSplit.routes'));
router.use('/accounts', requireAuth, require('./account.routes'));
router.use('/transactions', requireAuth, require('./transaction.routes'));
router.use('/beneficiaries', requireAuth, require('./beneficiary.routes'));
router.use('/transfers', requireAuth, require('./transfer.routes'));
router.use('/statements', requireAuth, require('./statement.routes'));
router.use('/notifications', requireAuth, require('./notification.routes'));
router.use('/profile', requireAuth, require('./profile.routes'));
router.use('/security', requireAuth, require('./security.routes'));
router.use('/kyc', requireAuth, require('./kyc.routes'));
router.use('/scheduled-transfers', requireAuth, require('./scheduled.routes'));
router.use('/splits', requireAuth, require('./split.routes'));
router.use('/compliance', requireAuth, requireRole('compliance'), require('./compliance.routes'));

module.exports = router;
