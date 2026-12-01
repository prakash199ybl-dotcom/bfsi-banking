const securityService = require('../services/security.service');

function requestContext(req) {
  return { ip: req.ip, userAgent: req.headers['user-agent'] || '' };
}

async function overview(req, res, next) {
  try {
    res.json(await securityService.overview(req.user.id, requestContext(req)));
  } catch (err) {
    next(err);
  }
}

async function logoutOthers(req, res, next) {
  try {
    const revoked = await securityService.revokeOtherSessions(req.user.id, req.user.sessionId);
    res.json({ status: 'ok', other_sessions_revoked: revoked });
  } catch (err) {
    next(err);
  }
}

module.exports = { overview, logoutOthers };
