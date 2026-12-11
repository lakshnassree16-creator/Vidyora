const express = require('express');
const certificateController = require('../controllers/certificateController');
const { validateBody } = require('../middleware/validateRequest');
const { validateCertificateGeneratePayload } = require('../validators/examValidator');
const { sensitiveEndpointLimiter } = require('../middleware/rateLimiter');
const { requireAuth } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/roleMiddleware');

const router = express.Router();

// Admin listing of issued certificates
router.get('/', requireAuth, requireAdmin, certificateController.listCertificatesAdmin);

// Protected student certificate actions
router.get('/eligibility', requireAuth, certificateController.checkEligibility);
router.post(
  '/generate',
  requireAuth,
  sensitiveEndpointLimiter,
  validateBody(validateCertificateGeneratePayload),
  certificateController.generateCertificate
);

// Public controlled verification endpoint (omits sensitive account data)
router.get('/verify/:certificateId', certificateController.verifyCertificate);

// Protected personal certificate PDF download (owner or admin only)
router.get('/:certificateId/download', requireAuth, certificateController.downloadCertificatePdf);

module.exports = router;
