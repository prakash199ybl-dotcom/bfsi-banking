const models = require('../models');
const { ApiError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const { emitToUser } = require('../sockets/emitter');

const { Notification } = models;

const UUID_PATTERN = /^[0-9a-f-]{36}$/i;

function mapNotification(row) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    is_read: row.is_read,
    metadata: row.metadata,
    created_at: row.createdAt,
  };
}

async function push({ userId, type = 'system', title, body, metadata = null }) {
  try {
    const row = await Notification.create({
      user_id: userId,
      type,
      title,
      body,
      is_read: false,
      metadata,
    });
    const dto = mapNotification(row);
    emitToUser(userId, 'notification:new', dto);
    return dto;
  } catch (err) {
    logger.warn(`Notification failed for user ${userId}: ${err.message}`);
    return null;
  }
}

async function list(userId, { limit, offset, unread_only }) {
  const where = { user_id: userId };
  if (unread_only) where.is_read = false;

  const { rows, count } = await Notification.findAndCountAll({
    where,
    order: [['createdAt', 'DESC']],
    limit,
    offset,
  });

  return {
    items: rows.map(mapNotification),
    pagination: { total: count, limit, offset, has_more: offset + rows.length < count },
  };
}

async function unreadCount(userId) {
  const count = await Notification.count({ where: { user_id: userId, is_read: false } });
  return { unread: count };
}

async function markRead(userId, id) {
  if (!UUID_PATTERN.test(String(id))) throw new ApiError(404, 'Notification not found');
  const [updated] = await Notification.update(
    { is_read: true },
    { where: { id, user_id: userId } }
  );
  if (!updated) throw new ApiError(404, 'Notification not found');
  return { status: 'ok' };
}

async function markAllRead(userId) {
  const [updated] = await Notification.update(
    { is_read: true },
    { where: { user_id: userId, is_read: false } }
  );
  return { status: 'ok', updated };
}

module.exports = { push, list, unreadCount, markRead, markAllRead, mapNotification };
