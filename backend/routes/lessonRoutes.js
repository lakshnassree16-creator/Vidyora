const express = require('express');
const lessonController = require('../controllers/lessonController');
const { validateIntParam, validateBody } = require('../middleware/validateRequest');
const { validateLessonPayload } = require('../validators/courseValidator');

const router = express.Router();

router.get('/:id', validateIntParam('id'), lessonController.getLessonById);
router.post('/', validateBody(validateLessonPayload), lessonController.createLesson);
router.put('/:id', validateIntParam('id'), validateBody(validateLessonPayload), lessonController.updateLesson);
router.delete('/:id', validateIntParam('id'), lessonController.deleteLesson);

module.exports = router;
