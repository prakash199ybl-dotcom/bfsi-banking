const transactionService = require('../services/transaction.service');
const categorization = require('../services/categorization.service');

async function list(req, res, next) {
  try {
    const result = await transactionService.list(req.user.id, req.validatedQuery);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function detail(req, res, next) {
  try {
    const transaction = await transactionService.detail(req.user.id, req.params.id);
    res.json({ transaction });
  } catch (err) {
    next(err);
  }
}

async function analytics(req, res, next) {
  try {
    const result = await transactionService.analytics(req.user.id, req.validatedQuery);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function categories(req, res) {
  res.json({ categories: categorization.listCategories() });
}

module.exports = { list, detail, analytics, categories };
