const router = require('express').Router();
const controller = require('../controllers/transaction.controller');
const { schemas, validateQuery } = require('../utils/validators');

router.get('/', validateQuery(schemas.transactionQuery), controller.list);
router.get('/analytics', validateQuery(schemas.analyticsQuery), controller.analytics);
router.get('/categories', controller.categories);
router.get('/:id', controller.detail);

module.exports = router;
