const transferService = require('../services/transfer.service');

function requestContext(req) {
  return { ip: req.ip, userAgent: req.headers['user-agent'] || '' };
}

async function create(req, res, next) {
  try {
    const result = await transferService.initiate(req.user.id, req.body, requestContext(req));
    res.status(result.status === 'otp_required' ? 202 : 201).json(result);
  } catch (err) {
    next(err);
  }
}

async function confirm(req, res, next) {
  try {
    const result = await transferService.confirm(req.user.id, req.body.code);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = { create, confirm };
