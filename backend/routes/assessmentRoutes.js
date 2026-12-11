const express = require('express');
const assessmentController = require('../controllers/assessmentController');
const { validateIntParam, validateBody } = require('../middleware/validateRequest');
const {
  validateAssessmentPayload,
  validateAssessmentSubmission
} = require('../validators/assessmentValidator');
const { sensitiveEndpointLimiter } = require('../middleware/rateLimiter');
const { requireAuth } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/roleMiddleware');

const router = express.Router();

router.get('/:id', requireAuth, validateIntParam('id'), assessmentController.getAssessmentById);
router.post('/', requireAuth, requireAdmin, validateBody(validateAssessmentPayload), assessmentController.createAssessment);
router.put('/:id', requireAuth, requireAdmin, validateIntParam('id'), validateBody(validateAssessmentPayload), assessmentController.updateAssessment);
router.delete('/:id', requireAuth, requireAdmin, validateIntParam('id'), assessmentController.deleteAssessment);
router.post(
  '/:id/submit',
  requireAuth,
  sensitiveEndpointLimiter,
  validateIntParam('id'),
  validateBody(validateAssessmentSubmission),
  assessmentController.submitAssessment
);

module.exports = router;
