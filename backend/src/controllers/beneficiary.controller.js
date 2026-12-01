const beneficiaryService = require('../services/beneficiary.service');

async function list(req, res, next) {
  try {
    const beneficiaries = await beneficiaryService.list(req.user.id);
    res.json({ beneficiaries });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const beneficiary = await beneficiaryService.create(req.user.id, req.body);
    res.status(201).json({ beneficiary });
  } catch (err) {
    next(err);
  }
}

async function remove(req, res, next) {
  try {
    await beneficiaryService.remove(req.user.id, req.params.id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

module.exports = { list, create, remove };
