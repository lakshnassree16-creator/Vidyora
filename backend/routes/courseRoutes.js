const express = require('express');
const courseController = require('../controllers/courseController');
const moduleController = require('../controllers/moduleController');
const { validateIntParam, validateBody } = require('../middleware/validateRequest');
const { validateCoursePayload } = require('../validators/courseValidator');
const { requireAuth, optionalAuth } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/roleMiddleware');

const router = express.Router();

router.get('/', optionalAuth, courseController.listCourses);
router.get('/:id', validateIntParam('id'), courseController.getCourseById);
router.post('/', requireAuth, requireAdmin, validateBody(validateCoursePayload), courseController.createCourse);
router.put('/:id', requireAuth, requireAdmin, validateIntParam('id'), validateBody(validateCoursePayload), courseController.updateCourse);
router.delete('/:id', requireAuth, requireAdmin, validateIntParam('id'), courseController.deleteCourse);

// Nested modules listing
router.get('/:courseId/modules', validateIntParam('courseId'), moduleController.listModulesByCourse);

module.exports = router;
