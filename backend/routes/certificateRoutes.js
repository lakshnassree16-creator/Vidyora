const express = require('express');
const certificateController = require('../controllers/certificateController');
const { validateBody } = require('../middleware/validateRequest');
const { validateCertificateGeneratePayload } = require('../validators/examValidator');
const { sensitiveEndpointLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.get('/', certificateController.listCertificatesAdmin);
router.get('/eligibility', certificateController.checkEligibility);
router.post(
  '/generate',
  sensitiveEndpointLimiter,
  validateBody(validateCertificateGeneratePayload),
  certificateController.generateCertificate
);
router.get('/verify/:certificateId', certificateController.verifyCertificate);
router.get('/:certificateId/download', certificateController.downloadCertificatePdf);

module.exports = router;
