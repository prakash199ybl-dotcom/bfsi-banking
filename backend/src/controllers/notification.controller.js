const notificationService = require('../services/notification.service');

async function list(req, res, next) {
  try {
    const result = await notificationService.list(req.user.id, req.validatedQuery);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function unreadCount(req, res, next) {
  try {
    res.json(await notificationService.unreadCount(req.user.id));
  } catch (err) {
    next(err);
  }
}

async function markRead(req, res, next) {
  try {
    res.json(await notificationService.markRead(req.user.id, req.params.id));
  } catch (err) {
    next(err);
  }
}

async function markAllRead(req, res, next) {
  try {
    res.json(await notificationService.markAllRead(req.user.id));
  } catch (err) {
    next(err);
  }
}

module.exports = { list, unreadCount, markRead, markAllRead };
