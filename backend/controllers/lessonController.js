const sanitizeHtml = require('sanitize-html');
const db = require('../config/database');
const { sendSuccess } = require('../utils/apiResponse');
const { AppError } = require('../middleware/errorHandler');

function sanitizeLessonHtml(dirtyHtml) {
  return sanitizeHtml(dirtyHtml, {
    allowedTags: [
      'h2', 'h3', 'h4', 'p', 'br', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i',
      'code', 'pre', 'blockquote', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'span'
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height'],
      code: ['class'],
      span: ['class']
    },
    allowedSchemes: ['http', 'https']
  });
}

function extractYouTubeId(url) {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      return parsed.pathname.slice(1).split('/')[0] || null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname.startsWith('/embed/')) {
        return parsed.pathname.split('/embed/')[1].split('/')[0] || null;
      }
      return parsed.searchParams.get('v');
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * GET /api/modules/:moduleId/lessons
 */
async function listLessonsByModule(req, res, next) {
  try {
    const moduleId = req.params.moduleId;
    const modCheck = await db.query('SELECT id, title FROM course_modules WHERE id = $1', [moduleId]);
    if (modCheck.rows.length === 0) {
      throw new AppError(404, 'Module not found.', 'RESOURCE_NOT_FOUND');
    }

    const lessonsRes = await db.query(
      'SELECT * FROM lessons WHERE module_id = $1 ORDER BY lesson_order ASC',
      [moduleId]
    );

    const lessons = lessonsRes.rows.map((l) => ({
      ...l,
      content_html: sanitizeLessonHtml(l.content_html),
      youtube_video_id: extractYouTubeId(l.video_url)
    }));

    return sendSuccess(res, 200, 'Lessons retrieved successfully', lessons);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/lessons/:id
 */
async function getLessonById(req, res, next) {
  try {
    const lessonId = req.params.id;
    const lessonRes = await db.query(
      `SELECT l.*, cm.course_id, cm.title AS module_title, cm.module_order, c.title AS course_title
       FROM lessons l
       INNER JOIN course_modules cm ON cm.id = l.module_id
       INNER JOIN courses c ON c.id = cm.course_id
       WHERE l.id = $1`,
      [lessonId]
    );

    if (lessonRes.rows.length === 0) {
      throw new AppError(404, 'Lesson not found.', 'RESOURCE_NOT_FOUND');
    }

    const lesson = lessonRes.rows[0];
    return sendSuccess(res, 200, 'Lesson retrieved successfully', {
      ...lesson,
      content_html: sanitizeLessonHtml(lesson.content_html),
      youtube_video_id: extractYouTubeId(lesson.video_url)
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/lessons
 */
async function createLesson(req, res, next) {
  try {
    const moduleId = Number(req.body.module_id);
    const modCheck = await db.query('SELECT id FROM course_modules WHERE id = $1', [moduleId]);
    if (modCheck.rows.length === 0) {
      throw new AppError(404, 'Parent module not found.', 'MODULE_NOT_FOUND');
    }

    let order = req.body.lesson_order ? Number(req.body.lesson_order) : null;
    if (!order) {
      const maxRes = await db.query(
        'SELECT COALESCE(MAX(lesson_order), 0) + 1 AS next_order FROM lessons WHERE module_id = $1',
        [moduleId]
      );
      order = Number(maxRes.rows[0].next_order);
    }

    const cleanHtml = sanitizeLessonHtml(req.body.content_html);

    const inserted = await db.query(
      `INSERT INTO lessons
         (module_id, title, description, content_type, video_url, content_html, code_example,
          practical_exercise, learning_objectives, resource_url, resource_label, estimated_minutes, lesson_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13)
       RETURNING *`,
      [
        moduleId,
        req.body.title.trim(),
        req.body.description.trim(),
        req.body.content_type,
        req.body.video_url ? req.body.video_url.trim() : null,
        cleanHtml,
        req.body.code_example || null,
        req.body.practical_exercise || null,
        JSON.stringify(Array.isArray(req.body.learning_objectives) ? req.body.learning_objectives : []),
        req.body.resource_url ? req.body.resource_url.trim() : null,
        req.body.resource_label ? req.body.resource_label.trim() : null,
        req.body.estimated_minutes ? Number(req.body.estimated_minutes) : 15,
        order
      ]
    );

    const created = inserted.rows[0];
    return sendSuccess(res, 201, 'Lesson created successfully', {
      ...created,
      youtube_video_id: extractYouTubeId(created.video_url)
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/lessons/:id
 */
async function updateLesson(req, res, next) {
  try {
    const lessonId = req.params.id;
    const existingRes = await db.query('SELECT * FROM lessons WHERE id = $1', [lessonId]);
    if (existingRes.rows.length === 0) {
      throw new AppError(404, 'Lesson not found.', 'RESOURCE_NOT_FOUND');
    }

    const current = existingRes.rows[0];
    const cleanHtml =
      req.body.content_html !== undefined
        ? sanitizeLessonHtml(req.body.content_html)
        : current.content_html;

    const updated = await db.query(
      `UPDATE lessons
       SET title = $1,
           description = $2,
           content_type = $3,
           video_url = $4,
           content_html = $5,
           code_example = $6,
           practical_exercise = $7,
           learning_objectives = $8::jsonb,
           resource_url = $9,
           resource_label = $10,
           estimated_minutes = $11,
           lesson_order = $12,
           updated_at = NOW()
       WHERE id = $13
       RETURNING *`,
      [
        req.body.title !== undefined ? req.body.title.trim() : current.title,
        req.body.description !== undefined ? req.body.description.trim() : current.description,
        req.body.content_type !== undefined ? req.body.content_type : current.content_type,
        req.body.video_url !== undefined ? (req.body.video_url ? req.body.video_url.trim() : null) : current.video_url,
        cleanHtml,
        req.body.code_example !== undefined ? req.body.code_example : current.code_example,
        req.body.practical_exercise !== undefined ? req.body.practical_exercise : current.practical_exercise,
        JSON.stringify(
          req.body.learning_objectives !== undefined
            ? req.body.learning_objectives
            : current.learning_objectives
        ),
        req.body.resource_url !== undefined ? req.body.resource_url : current.resource_url,
        req.body.resource_label !== undefined ? req.body.resource_label : current.resource_label,
        req.body.estimated_minutes !== undefined
          ? Number(req.body.estimated_minutes)
          : current.estimated_minutes,
        req.body.lesson_order !== undefined ? Number(req.body.lesson_order) : current.lesson_order,
        lessonId
      ]
    );

    const row = updated.rows[0];
    return sendSuccess(res, 200, 'Lesson updated successfully', {
      ...row,
      youtube_video_id: extractYouTubeId(row.video_url)
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/lessons/:id
 */
async function deleteLesson(req, res, next) {
  try {
    const lessonId = req.params.id;
    const deleted = await db.query('DELETE FROM lessons WHERE id = $1 RETURNING id, title', [lessonId]);
    if (deleted.rows.length === 0) {
      throw new AppError(404, 'Lesson not found.', 'RESOURCE_NOT_FOUND');
    }
    return sendSuccess(res, 200, 'Lesson deleted successfully', deleted.rows[0]);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listLessonsByModule,
  getLessonById,
  createLesson,
  updateLesson,
  deleteLesson
};
