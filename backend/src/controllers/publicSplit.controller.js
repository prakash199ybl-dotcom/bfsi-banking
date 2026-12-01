const splitService = require('../services/split.service');

async function show(req, res, next) {
  try {
    res.json({ split: await splitService.publicShow(req.params.token) });
  } catch (err) {
    next(err);
  }
}

module.exports = { show };
