const router = require('express').Router();
const controller = require('../controllers/notification.controller');
const { validateQuery, schemas } = require('../utils/validators');

router.get('/', validateQuery(schemas.notificationQuery), controller.list);
router.get('/unread-count', controller.unreadCount);
router.post('/read-all', controller.markAllRead);
router.patch('/:id/read', controller.markRead);

module.exports = router;
