const splitService = require('../services/split.service');

async function list(req, res, next) {
  try {
    res.json(await splitService.listForUser(req.user.id));
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const split = await splitService.create(req.user.id, req.body);
    res.status(201).json({ split });
  } catch (err) {
    next(err);
  }
}

async function detail(req, res, next) {
  try {
    res.json({ split: await splitService.detail(req.user.id, req.params.id) });
  } catch (err) {
    next(err);
  }
}

async function byTransaction(req, res, next) {
  try {
    res.json({ split: await splitService.byTransaction(req.user.id, req.params.transactionId) });
  } catch (err) {
    next(err);
  }
}

async function markPaid(req, res, next) {
  try {
    const split = await splitService.markPaid(req.user.id, req.params.id, req.params.shareId);
    res.json({ split });
  } catch (err) {
    next(err);
  }
}

async function confirmShare(req, res, next) {
  try {
    const split = await splitService.confirmShare(req.user.id, req.params.id, req.params.shareId);
    res.json({ split });
  } catch (err) {
    next(err);
  }
}

async function cancel(req, res, next) {
  try {
    res.json({ split: await splitService.cancel(req.user.id, req.params.id) });
  } catch (err) {
    next(err);
  }
}

async function resendInvites(req, res, next) {
  try {
    res.json(await splitService.resendInvites(req.user.id, req.params.id));
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create, detail, byTransaction, markPaid, confirmShare, cancel, resendInvites };
