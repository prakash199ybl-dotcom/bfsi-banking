const router = require('express').Router();
const controller = require('../controllers/security.controller');

router.get('/overview', controller.overview);
router.post('/logout-others', controller.logoutOthers);

module.exports = router;
