const complianceService = require('../services/compliance.service');
const kycService = require('../services/kyc.service');
const amlService = require('../services/aml.service');

async function overview(req, res, next) {
  try {
    res.json(await complianceService.overview());
  } catch (err) {
    next(err);
  }
}

async function kycList(req, res, next) {
  try {
    const items = await kycService.listForCompliance(req.validatedQuery);
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

async function kycReview(req, res, next) {
  try {
    const submission = await kycService.review(req.user.id, req.params.id, req.body);
    res.json({ submission });
  } catch (err) {
    next(err);
  }
}

async function amlList(req, res, next) {
  try {
    const items = await amlService.list(req.validatedQuery);
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

async function amlReview(req, res, next) {
  try {
    const alert = await amlService.review(req.user.id, req.params.id, req.body);
    res.json({ alert });
  } catch (err) {
    next(err);
  }
}

module.exports = { overview, kycList, kycReview, amlList, amlReview };
