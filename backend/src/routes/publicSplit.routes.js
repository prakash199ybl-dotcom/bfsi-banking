const router = require('express').Router();
const controller = require('../controllers/publicSplit.controller');

router.get('/:token', controller.show);
router.post('/:token/pay', controller.pay);

module.exports = router;
