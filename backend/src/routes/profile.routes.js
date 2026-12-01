const router = require('express').Router();
const controller = require('../controllers/profile.controller');
const { validate, schemas } = require('../utils/validators');

router.get('/', controller.get);
router.patch('/', validate(schemas.profileUpdate), controller.update);
router.post('/change-password', validate(schemas.changePassword), controller.changePassword);

module.exports = router;
