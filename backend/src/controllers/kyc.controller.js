const kycService = require('../services/kyc.service');

async function status(req, res, next) {
  try {
    res.json(await kycService.status(req.user.id));
  } catch (err) {
    next(err);
  }
}

async function submit(req, res, next) {
  try {
    const submission = await kycService.submit(req.user.id, req.body);
    res.status(201).json({ submission });
  } catch (err) {
    next(err);
  }
}

module.exports = { status, submit };
