const router = require('express').Router();
const controller = require('../controllers/beneficiary.controller');
const { validate, schemas } = require('../utils/validators');

router.get('/', controller.list);
router.post('/', validate(schemas.beneficiaryCreate), controller.create);
router.delete('/:id', controller.remove);

module.exports = router;
