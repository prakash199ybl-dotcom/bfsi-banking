const bcrypt = require('bcrypt');
const models = require('../models');
const { ApiError } = require('../middleware/errorHandler');
const accountService = require('./account.service');
const securityService = require('./security.service');
const notificationService = require('./notification.service');

const { User } = models;

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    kyc_status: user.kyc_status,
    created_at: user.createdAt,
  };
}

async function getProfile(userId) {
  const user = await User.findByPk(userId);
  if (!user) throw new ApiError(404, 'User not found');

  const accounts = await accountService.list(userId);
  const unread = await notificationService.unreadCount(userId);

  return { user: publicUser(user), accounts, unread_notifications: unread.unread };
}

async function updateProfile(userId, payload) {
  const user = await User.findByPk(userId);
  if (!user) throw new ApiError(404, 'User not found');

  const fields = {};
  if (payload.name !== undefined) fields.name = payload.name;
  if (payload.phone !== undefined) fields.phone = payload.phone;
  if (!Object.keys(fields).length) throw new ApiError(400, 'Nothing to update');

  await user.update(fields);
  return publicUser(user);
}

async function changePassword(userId, { current_password, new_password, revoke_other_sessions }, currentSessionId) {
  const user = await User.findByPk(userId);
  if (!user) throw new ApiError(404, 'User not found');

  const matches = await bcrypt.compare(current_password, user.password_hash);
  if (!matches) throw new ApiError(400, 'Current password is incorrect');

  user.password_hash = await bcrypt.hash(new_password, 12);
  await user.save();

  const revoked = revoke_other_sessions ? await securityService.revokeOtherSessions(userId, currentSessionId) : 0;

  await notificationService.push({
    userId,
    type: 'security',
    title: 'Password changed',
    body: "Your account password was changed. If this wasn't you, contact support immediately.",
  });

  return { status: 'ok', other_sessions_revoked: revoked };
}

module.exports = { getProfile, updateProfile, changePassword, publicUser };
