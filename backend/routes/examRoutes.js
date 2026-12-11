const express = require('express');
const examController = require('../controllers/examController');
const { validateIntParam, validateBody } = require('../middleware/validateRequest');
const {
  validateExamSubmission,
  validateExamConfig,
  validateExamQuestionPayload
} = require('../validators/examValidator');
const { sensitiveEndpointLimiter } = require('../middleware/rateLimiter');
const { requireAuth } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/roleMiddleware');

const router = express.Router();

router.delete('/questions/:questionId', requireAuth, requireAdmin, validateIntParam('questionId'), examController.deleteExamQuestion);
router.get('/:courseId', requireAuth, validateIntParam('courseId'), examController.getCourseFinalExam);
router.put('/:courseId', requireAuth, requireAdmin, validateIntParam('courseId'), validateBody(validateExamConfig), examController.updateExamConfig);
router.post(
  '/:courseId/submit',
  requireAuth,
  sensitiveEndpointLimiter,
  validateIntParam('courseId'),
  validateBody(validateExamSubmission),
  examController.submitFinalExam
);
router.get('/:courseId/questions', requireAuth, requireAdmin, validateIntParam('courseId'), examController.listExamQuestionsAdmin);
router.post(
  '/:courseId/questions',
  requireAuth,
  requireAdmin,
  validateIntParam('courseId'),
  validateBody(validateExamQuestionPayload),
  examController.addExamQuestion
);

module.exports = router;
