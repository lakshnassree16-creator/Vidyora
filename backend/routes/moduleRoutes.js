const express = require('express');
const moduleController = require('../controllers/moduleController');
const lessonController = require('../controllers/lessonController');
const assessmentController = require('../controllers/assessmentController');
const { validateIntParam, validateBody } = require('../middleware/validateRequest');
const { validateModulePayload } = require('../validators/courseValidator');

const router = express.Router();

router.get('/:id', validateIntParam('id'), moduleController.getModuleById);
router.post('/', validateBody(validateModulePayload), moduleController.createModule);
router.put('/:id', validateIntParam('id'), validateBody(validateModulePayload), moduleController.updateModule);
router.delete('/:id', validateIntParam('id'), moduleController.deleteModule);

// Nested lessons & assessment lookups
router.get('/:moduleId/lessons', validateIntParam('moduleId'), lessonController.listLessonsByModule);
router.get('/:moduleId/assessment', validateIntParam('moduleId'), assessmentController.getAssessmentByModule);

module.exports = router;
