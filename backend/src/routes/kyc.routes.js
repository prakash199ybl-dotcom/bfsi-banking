const router = require('express').Router();
const controller = require('../controllers/kyc.controller');
const { validate, schemas } = require('../utils/validators');

router.get('/status', controller.status);
router.post('/submit', validate(schemas.kycSubmit), controller.submit);

module.exports = router;
