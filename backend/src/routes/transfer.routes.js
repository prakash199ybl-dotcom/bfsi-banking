const router = require('express').Router();
const controller = require('../controllers/transfer.controller');
const { validate, schemas } = require('../utils/validators');

router.post('/', validate(schemas.transferCreate), controller.create);
router.post('/confirm', validate(schemas.transferConfirm), controller.confirm);

module.exports = router;
