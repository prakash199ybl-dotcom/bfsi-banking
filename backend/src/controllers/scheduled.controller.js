const scheduledService = require('../services/scheduled.service');

async function list(req, res, next) {
  try {
    res.json({ items: await scheduledService.list(req.user.id) });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const schedule = await scheduledService.create(req.user.id, req.body);
    res.status(201).json({ schedule });
  } catch (err) {
    next(err);
  }
}

async function pause(req, res, next) {
  try {
    res.json({ schedule: await scheduledService.pause(req.user.id, req.params.id) });
  } catch (err) {
    next(err);
  }
}

async function resume(req, res, next) {
  try {
    res.json({ schedule: await scheduledService.resume(req.user.id, req.params.id) });
  } catch (err) {
    next(err);
  }
}

async function cancel(req, res, next) {
  try {
    res.json({ schedule: await scheduledService.cancel(req.user.id, req.params.id) });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create, pause, resume, cancel };
