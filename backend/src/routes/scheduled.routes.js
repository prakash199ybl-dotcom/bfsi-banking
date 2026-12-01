const router = require('express').Router();
const controller = require('../controllers/scheduled.controller');
const { validate, schemas } = require('../utils/validators');

router.get('/', controller.list);
router.post('/', validate(schemas.scheduledCreate), controller.create);
router.patch('/:id/pause', controller.pause);
router.patch('/:id/resume', controller.resume);
router.delete('/:id', controller.cancel);

module.exports = router;
