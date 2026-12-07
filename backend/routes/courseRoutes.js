const express = require('express');
const courseController = require('../controllers/courseController');
const moduleController = require('../controllers/moduleController');
const { validateIntParam, validateBody } = require('../middleware/validateRequest');
const { validateCoursePayload } = require('../validators/courseValidator');

const router = express.Router();

router.get('/', courseController.listCourses);
router.get('/:id', validateIntParam('id'), courseController.getCourseById);
router.post('/', validateBody(validateCoursePayload), courseController.createCourse);
router.put('/:id', validateIntParam('id'), validateBody(validateCoursePayload), courseController.updateCourse);
router.delete('/:id', validateIntParam('id'), courseController.deleteCourse);

// Nested modules listing
router.get('/:courseId/modules', validateIntParam('courseId'), moduleController.listModulesByCourse);

module.exports = router;
