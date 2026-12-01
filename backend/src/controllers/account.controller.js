const accountService = require('../services/account.service');

async function list(req, res, next) {
  try {
    const accounts = await accountService.list(req.user.id);
    res.json({ accounts });
  } catch (err) {
    next(err);
  }
}

async function detail(req, res, next) {
  try {
    const account = await accountService.detail(req.user.id, req.params.id);
    res.json({ account });
  } catch (err) {
    next(err);
  }
}

module.exports = { list, detail };
