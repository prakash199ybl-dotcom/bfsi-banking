const router = require('express').Router();
const controller = require('../controllers/publicSplit.controller');

router.get('/:token', controller.show);

module.exports = router;
