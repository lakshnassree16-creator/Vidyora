const express = require('express');
const examController = require('../controllers/examController');
const { validateIntParam, validateBody } = require('../middleware/validateRequest');
const {
  validateExamSubmission,
  validateExamConfig,
  validateExamQuestionPayload
} = require('../validators/examValidator');
const { sensitiveEndpointLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.delete('/questions/:questionId', validateIntParam('questionId'), examController.deleteExamQuestion);
router.get('/:courseId', validateIntParam('courseId'), examController.getCourseFinalExam);
router.put('/:courseId', validateIntParam('courseId'), validateBody(validateExamConfig), examController.updateExamConfig);
router.post(
  '/:courseId/submit',
  sensitiveEndpointLimiter,
  validateIntParam('courseId'),
  validateBody(validateExamSubmission),
  examController.submitFinalExam
);
router.get('/:courseId/questions', validateIntParam('courseId'), examController.listExamQuestionsAdmin);
router.post(
  '/:courseId/questions',
  validateIntParam('courseId'),
  validateBody(validateExamQuestionPayload),
  examController.addExamQuestion
);

module.exports = router;
