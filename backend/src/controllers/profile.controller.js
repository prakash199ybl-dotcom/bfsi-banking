const profileService = require('../services/profile.service');

async function get(req, res, next) {
  try {
    res.json(await profileService.getProfile(req.user.id));
  } catch (err) {
    next(err);
  }
}

async function update(req, res, next) {
  try {
    const user = await profileService.updateProfile(req.user.id, req.body);
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const result = await profileService.changePassword(req.user.id, req.body, req.user.sessionId);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = { get, update, changePassword };
