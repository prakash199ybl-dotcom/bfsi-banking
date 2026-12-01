const router = require('express').Router();
const controller = require('../controllers/split.controller');
const { validate, schemas } = require('../utils/validators');

router.get('/', controller.list);
router.post('/', validate(schemas.splitCreate), controller.create);
router.get('/transaction/:transactionId', controller.byTransaction);
router.get('/:id', controller.detail);
router.post('/:id/shares/:shareId/mark-paid', controller.markPaid);
router.post('/:id/shares/:shareId/confirm', controller.confirmShare);
router.post('/:id/invites', controller.resendInvites);
router.delete('/:id', controller.cancel);

module.exports = router;
