const express = require('express');
const lessonController = require('../controllers/lessonController');
const { validateIntParam, validateBody } = require('../middleware/validateRequest');
const { validateLessonPayload } = require('../validators/courseValidator');
const { requireAuth } = require('../middleware/authMiddleware');
const { requireAdmin } = require('../middleware/roleMiddleware');

const router = express.Router();

router.get('/:id', requireAuth, validateIntParam('id'), lessonController.getLessonById);
router.post('/', requireAuth, requireAdmin, validateBody(validateLessonPayload), lessonController.createLesson);
router.put('/:id', requireAuth, requireAdmin, validateIntParam('id'), validateBody(validateLessonPayload), lessonController.updateLesson);
router.delete('/:id', requireAuth, requireAdmin, validateIntParam('id'), lessonController.deleteLesson);

module.exports = router;
