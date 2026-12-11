const express = require('express');
const moduleController = require('../controllers/moduleController');
const lessonController = require('../controllers/lessonController');
const assessmentController = require('../controllers/assessmentController');
const { validateIntParam, validateBody } = require('../middleware/validateRequest');
const { validateModulePayload } = require('../validators/courseValidator');
const { requireAuth } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/roleMiddleware');

const router = express.Router();

router.get('/:id', requireAuth, validateIntParam('id'), moduleController.getModuleById);
router.post('/', requireAuth, requireAdmin, validateBody(validateModulePayload), moduleController.createModule);
router.put('/:id', requireAuth, requireAdmin, validateIntParam('id'), validateBody(validateModulePayload), moduleController.updateModule);
router.delete('/:id', requireAuth, requireAdmin, validateIntParam('id'), moduleController.deleteModule);

// Nested lessons & assessment lookups (authenticated learners only)
router.get('/:moduleId/lessons', requireAuth, validateIntParam('moduleId'), lessonController.listLessonsByModule);
router.get('/:moduleId/assessment', requireAuth, validateIntParam('moduleId'), assessmentController.getAssessmentByModule);

module.exports = router;
