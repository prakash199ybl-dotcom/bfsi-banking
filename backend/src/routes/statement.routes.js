const router = require('express').Router();
const controller = require('../controllers/statement.controller');
const { validateQuery, schemas } = require('../utils/validators');

router.get('/', validateQuery(schemas.statementQuery), controller.download);

module.exports = router;
