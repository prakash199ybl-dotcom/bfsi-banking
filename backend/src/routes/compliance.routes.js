const router = require('express').Router();
const controller = require('../controllers/compliance.controller');
const { validate, validateQuery, schemas } = require('../utils/validators');

router.get('/overview', controller.overview);
router.get('/kyc', validateQuery(schemas.complianceKycQuery), controller.kycList);
router.post('/kyc/:id/review', validate(schemas.kycReview), controller.kycReview);
router.get('/aml', validateQuery(schemas.amlQuery), controller.amlList);
router.post('/aml/:id/review', validate(schemas.amlReview), controller.amlReview);

module.exports = router;
