const express = require('express');
const assessmentController = require('../controllers/assessmentController');
const { validateIntParam, validateBody } = require('../middleware/validateRequest');
const {
  validateAssessmentPayload,
  validateAssessmentSubmission
} = require('../validators/assessmentValidator');
const { sensitiveEndpointLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.get('/:id', validateIntParam('id'), assessmentController.getAssessmentById);
router.post('/', validateBody(validateAssessmentPayload), assessmentController.createAssessment);
router.put('/:id', validateIntParam('id'), validateBody(validateAssessmentPayload), assessmentController.updateAssessment);
router.delete('/:id', validateIntParam('id'), assessmentController.deleteAssessment);
router.post(
  '/:id/submit',
  sensitiveEndpointLimiter,
  validateIntParam('id'),
  validateBody(validateAssessmentSubmission),
  assessmentController.submitAssessment
);

module.exports = router;
