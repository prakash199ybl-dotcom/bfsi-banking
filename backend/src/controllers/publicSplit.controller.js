const splitService = require('../services/split.service');

async function show(req, res, next) {
  try {
    const split = await splitService.publicShow(req.params.token, { shareToken: req.query.share });
    res.json({ split });
  } catch (err) {
    next(err);
  }
}

async function pay(req, res, next) {
  try {
    const split = await splitService.markPaidByToken(req.params.token, req.body?.share_token);
    res.json({ split });
  } catch (err) {
    next(err);
  }
}

module.exports = { show, pay };
