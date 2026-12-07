const db = require('../config/database');
const { sendSuccess } = require('../utils/apiResponse');
const { AppError } = require('../middleware/errorHandler');

/**
 * GET /api/courses/:courseId/modules
 */
async function listModulesByCourse(req, res, next) {
  try {
    const courseId = req.params.courseId;

    const courseCheck = await db.query('SELECT id, title FROM courses WHERE id = $1', [courseId]);
    if (courseCheck.rows.length === 0) {
      throw new AppError(404, 'Course not found.', 'RESOURCE_NOT_FOUND');
    }

    const modulesRes = await db.query(
      `SELECT
         cm.*,
         a.id AS assessment_id,
         a.title AS assessment_title,
         a.passing_score AS assessment_passing_score,
         COUNT(l.id)::int AS lesson_count
       FROM course_modules cm
       LEFT JOIN assessments a ON a.module_id = cm.id
       LEFT JOIN lessons l ON l.module_id = cm.id
       WHERE cm.course_id = $1
       GROUP BY cm.id, a.id, a.title, a.passing_score
       ORDER BY cm.module_order ASC`,
      [courseId]
    );

    return sendSuccess(res, 200, 'Course modules retrieved successfully', modulesRes.rows);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/modules/:id
 */
async function getModuleById(req, res, next) {
  try {
    const moduleId = req.params.id;
    const modRes = await db.query(
      `SELECT cm.*, c.title AS course_title, a.id AS assessment_id
       FROM course_modules cm
       INNER JOIN courses c ON c.id = cm.course_id
       LEFT JOIN assessments a ON a.module_id = cm.id
       WHERE cm.id = $1`,
      [moduleId]
    );

    if (modRes.rows.length === 0) {
      throw new AppError(404, 'Module not found.', 'RESOURCE_NOT_FOUND');
    }

    const lessonsRes = await db.query(
      'SELECT * FROM lessons WHERE module_id = $1 ORDER BY lesson_order ASC',
      [moduleId]
    );

    return sendSuccess(res, 200, 'Module retrieved successfully', {
      ...modRes.rows[0],
      lessons: lessonsRes.rows
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/modules
 */
async function createModule(req, res, next) {
  try {
    const courseId = Number(req.body.course_id);
    const courseCheck = await db.query('SELECT id FROM courses WHERE id = $1', [courseId]);
    if (courseCheck.rows.length === 0) {
      throw new AppError(404, 'Parent course not found.', 'COURSE_NOT_FOUND');
    }

    let order = req.body.module_order ? Number(req.body.module_order) : null;
    if (!order) {
      const maxRes = await db.query(
        'SELECT COALESCE(MAX(module_order), 0) + 1 AS next_order FROM course_modules WHERE course_id = $1',
        [courseId]
      );
      order = Number(maxRes.rows[0].next_order);
    }

    const inserted = await db.query(
      `INSERT INTO course_modules (course_id, title, description, module_order, is_mandatory)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        courseId,
        req.body.title.trim(),
        req.body.description.trim(),
        order,
        req.body.is_mandatory !== undefined ? Boolean(req.body.is_mandatory) : true
      ]
    );

    return sendSuccess(res, 201, 'Module created successfully', inserted.rows[0]);
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/modules/:id
 */
async function updateModule(req, res, next) {
  try {
    const moduleId = req.params.id;
    const existingRes = await db.query('SELECT * FROM course_modules WHERE id = $1', [moduleId]);
    if (existingRes.rows.length === 0) {
      throw new AppError(404, 'Module not found.', 'RESOURCE_NOT_FOUND');
    }

    const current = existingRes.rows[0];
    const updated = await db.query(
      `UPDATE course_modules
       SET title = $1,
           description = $2,
           module_order = $3,
           is_mandatory = $4,
           updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [
        req.body.title !== undefined ? req.body.title.trim() : current.title,
        req.body.description !== undefined ? req.body.description.trim() : current.description,
        req.body.module_order !== undefined ? Number(req.body.module_order) : current.module_order,
        req.body.is_mandatory !== undefined ? Boolean(req.body.is_mandatory) : current.is_mandatory,
        moduleId
      ]
    );

    return sendSuccess(res, 200, 'Module updated successfully', updated.rows[0]);
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/modules/:id
 */
async function deleteModule(req, res, next) {
  try {
    const moduleId = req.params.id;
    const deleted = await db.query(
      'DELETE FROM course_modules WHERE id = $1 RETURNING id, title',
      [moduleId]
    );
    if (deleted.rows.length === 0) {
      throw new AppError(404, 'Module not found.', 'RESOURCE_NOT_FOUND');
    }
    return sendSuccess(res, 200, 'Module deleted successfully', deleted.rows[0]);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listModulesByCourse,
  getModuleById,
  createModule,
  updateModule,
  deleteModule
};
