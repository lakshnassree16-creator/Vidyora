const db = require('../config/database');
const { sendSuccess } = require('../utils/apiResponse');
const { AppError } = require('../middleware/errorHandler');

function toSlug(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/**
 * GET /api/courses
 * Supports pagination, search, category filter, difficulty filter, sorting, and admin includeUnpublished.
 */
async function listCourses(req, res, next) {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
    const offset = (page - 1) * limit;

    const search = req.query.search ? String(req.query.search).trim() : '';
    const category = req.query.category ? String(req.query.category).trim() : '';
    const difficulty = req.query.difficulty ? String(req.query.difficulty).trim() : '';
    const sort = req.query.sort ? String(req.query.sort).trim() : 'featured';
    // SECURITY: Only verified admin users may view unpublished draft courses
    const includeUnpublished =
      req.query.includeUnpublished === 'true' && req.user && req.user.role === 'admin';

    const conditions = [];
    const params = [];

    if (!includeUnpublished) {
      conditions.push('c.is_published = TRUE');
    }

    if (search) {
      params.push(`%${search}%`);
      const pIdx = params.length;
      conditions.push(`(c.title ILIKE $${pIdx} OR c.short_description ILIKE $${pIdx} OR c.description ILIKE $${pIdx})`);
    }

    if (category) {
      params.push(category);
      const pIdx = params.length;
      conditions.push(`(cat.slug = $${pIdx} OR CAST(cat.id AS TEXT) = $${pIdx})`);
    }

    if (difficulty) {
      params.push(difficulty);
      conditions.push(`c.difficulty_level = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    let orderBy = 'c.is_featured DESC, c.id ASC';
    if (sort === 'title_asc') orderBy = 'c.title ASC';
    else if (sort === 'title_desc') orderBy = 'c.title DESC';
    else if (sort === 'newest') orderBy = 'c.created_at DESC';
    else if (sort === 'difficulty') {
      orderBy = `CASE c.difficulty_level WHEN 'Beginner' THEN 1 WHEN 'Intermediate' THEN 2 ELSE 3 END ASC, c.id ASC`;
    }

    const countQuery = `
      SELECT COUNT(DISTINCT c.id) AS total
      FROM courses c
      INNER JOIN categories cat ON cat.id = c.category_id
      ${whereClause}
    `;
    const countRes = await db.query(countQuery, params);
    const totalItems = Number(countRes.rows[0].total || 0);

    const dataParams = [...params, limit, offset];
    const dataQuery = `
      SELECT
        c.id,
        c.category_id,
        cat.name AS category_name,
        cat.slug AS category_slug,
        c.title,
        c.slug,
        c.short_description,
        c.description,
        c.thumbnail_url,
        c.difficulty_level,
        c.estimated_duration,
        c.learning_objectives,
        c.prerequisites,
        c.certificate_eligibility,
        c.is_published,
        c.is_featured,
        c.created_at,
        c.updated_at,
        COUNT(DISTINCT cm.id)::int AS module_count,
        COUNT(DISTINCT l.id)::int AS lesson_count
      FROM courses c
      INNER JOIN categories cat ON cat.id = c.category_id
      LEFT JOIN course_modules cm ON cm.course_id = c.id
      LEFT JOIN lessons l ON l.module_id = cm.id
      ${whereClause}
      GROUP BY c.id, cat.name, cat.slug
      ORDER BY ${orderBy}
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `;
    const result = await db.query(dataQuery, dataParams);

    return sendSuccess(res, 200, 'Courses retrieved successfully', result.rows, {
      page,
      limit,
      totalItems,
      totalPages: Math.max(1, Math.ceil(totalItems / limit))
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/courses/:id
 * Returns full course metadata, structured modules/lessons list, exam info, and sample/learner feedback.
 */
async function getCourseById(req, res, next) {
  try {
    const courseId = req.params.id;
    const courseRes = await db.query(
      `SELECT
         c.*,
         cat.name AS category_name,
         cat.slug AS category_slug
       FROM courses c
       INNER JOIN categories cat ON cat.id = c.category_id
       WHERE c.id = $1`,
      [courseId]
    );

    if (courseRes.rows.length === 0) {
      throw new AppError(404, 'Course not found.', 'RESOURCE_NOT_FOUND');
    }

    const course = courseRes.rows[0];

    const modulesRes = await db.query(
      `SELECT
         cm.*,
         a.id AS assessment_id,
         a.title AS assessment_title,
         a.passing_score AS assessment_passing_score
       FROM course_modules cm
       LEFT JOIN assessments a ON a.module_id = cm.id
       WHERE cm.course_id = $1
       ORDER BY cm.module_order ASC`,
      [courseId]
    );

    const lessonsRes = await db.query(
      `SELECT l.id, l.module_id, l.title, l.description, l.content_type, l.estimated_minutes, l.lesson_order
       FROM lessons l
       INNER JOIN course_modules cm ON cm.id = l.module_id
       WHERE cm.course_id = $1
       ORDER BY cm.module_order ASC, l.lesson_order ASC`,
      [courseId]
    );

    const lessonsByModule = new Map();
    for (const les of lessonsRes.rows) {
      if (!lessonsByModule.has(les.module_id)) lessonsByModule.set(les.module_id, []);
      lessonsByModule.get(les.module_id).push(les);
    }

    const modules = modulesRes.rows.map((m) => ({
      ...m,
      lessons: lessonsByModule.get(m.id) || []
    }));

    const examRes = await db.query(
      'SELECT id, title, description, total_marks, passing_marks, question_count, duration_minutes, max_attempts FROM final_exams WHERE course_id = $1',
      [courseId]
    );

    const feedbackRes = await db.query(
      'SELECT id, reviewer_name, reviewer_role, rating, comment, is_sample, created_at FROM course_feedback WHERE course_id = $1 ORDER BY created_at DESC LIMIT 10',
      [courseId]
    );

    return sendSuccess(res, 200, 'Course details retrieved successfully', {
      ...course,
      module_count: modules.length,
      lesson_count: lessonsRes.rows.length,
      modules,
      final_exam: examRes.rows[0] || null,
      feedback: feedbackRes.rows
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/courses
 */
async function createCourse(req, res, next) {
  try {
    const {
      category_id,
      title,
      short_description,
      description,
      thumbnail_url,
      difficulty_level,
      estimated_duration,
      learning_objectives = [],
      prerequisites = 'No prior experience required.',
      certificate_eligibility = 'Complete all mandatory modules, module assessments, and score at least 60/100 in the final examination.',
      is_published = true,
      is_featured = false
    } = req.body;

    const cleanTitle = title.trim();
    const slug = toSlug(req.body.slug || cleanTitle);

    // Check duplicate title or slug
    const dupCheck = await db.query(
      'SELECT id FROM courses WHERE LOWER(title) = LOWER($1) OR slug = $2',
      [cleanTitle, slug]
    );
    if (dupCheck.rows.length > 0) {
      throw new AppError(409, 'A course with this title or slug already exists.', 'DUPLICATE_COURSE');
    }

    // Verify category exists
    const catCheck = await db.query('SELECT id FROM categories WHERE id = $1', [Number(category_id)]);
    if (catCheck.rows.length === 0) {
      throw new AppError(400, 'Specified category_id does not exist.', 'INVALID_CATEGORY');
    }

    const result = await db.withTransaction(async (client) => {
      const insertCourse = await client.query(
        `INSERT INTO courses
           (category_id, title, slug, short_description, description, thumbnail_url, difficulty_level,
            estimated_duration, learning_objectives, prerequisites, certificate_eligibility, is_published, is_featured)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13)
         RETURNING *`,
        [
          Number(category_id),
          cleanTitle,
          slug,
          short_description.trim(),
          description.trim(),
          thumbnail_url ? thumbnail_url.trim() : 'assets/images/courses/web-dev.svg',
          difficulty_level,
          estimated_duration.trim(),
          JSON.stringify(learning_objectives),
          prerequisites.trim(),
          certificate_eligibility.trim(),
          Boolean(is_published),
          Boolean(is_featured)
        ]
      );

      const newCourse = insertCourse.rows[0];

      // Initialize default 100-mark final exam entry for the new course
      await client.query(
        `INSERT INTO final_exams (course_id, title, description, total_marks, passing_marks, question_count, marks_per_question, duration_minutes, max_attempts)
         VALUES ($1, $2, $3, 100, 60, 50, 2.00, 60, 3)`,
        [
          newCourse.id,
          `${newCourse.title} — Final Certification Examination`,
          `100-mark final examination for ${newCourse.title}. Score at least 60/100 to qualify for certification.`
        ]
      );

      return newCourse;
    });

    return sendSuccess(res, 201, 'Course created successfully', result);
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/courses/:id
 */
async function updateCourse(req, res, next) {
  try {
    const courseId = req.params.id;
    const existingRes = await db.query('SELECT * FROM courses WHERE id = $1', [courseId]);
    if (existingRes.rows.length === 0) {
      throw new AppError(404, 'Course not found.', 'RESOURCE_NOT_FOUND');
    }

    const current = existingRes.rows[0];

    if (req.body.category_id !== undefined) {
      const catCheck = await db.query('SELECT id FROM categories WHERE id = $1', [
        Number(req.body.category_id)
      ]);
      if (catCheck.rows.length === 0) {
        throw new AppError(400, 'Specified category_id does not exist.', 'INVALID_CATEGORY');
      }
    }

    const updatedTitle = req.body.title !== undefined ? req.body.title.trim() : current.title;
    const updatedSlug = req.body.title !== undefined ? toSlug(updatedTitle) : current.slug;

    if (updatedTitle.toLowerCase() !== current.title.toLowerCase()) {
      const dupCheck = await db.query(
        'SELECT id FROM courses WHERE (LOWER(title) = LOWER($1) OR slug = $2) AND id <> $3',
        [updatedTitle, updatedSlug, courseId]
      );
      if (dupCheck.rows.length > 0) {
        throw new AppError(409, 'Another course with this title already exists.', 'DUPLICATE_COURSE');
      }
    }

    const result = await db.query(
      `UPDATE courses
       SET category_id = $1,
           title = $2,
           slug = $3,
           short_description = $4,
           description = $5,
           thumbnail_url = $6,
           difficulty_level = $7,
           estimated_duration = $8,
           learning_objectives = $9::jsonb,
           prerequisites = $10,
           certificate_eligibility = $11,
           is_published = $12,
           is_featured = $13,
           updated_at = NOW()
       WHERE id = $14
       RETURNING *`,
      [
        req.body.category_id !== undefined ? Number(req.body.category_id) : current.category_id,
        updatedTitle,
        updatedSlug,
        req.body.short_description !== undefined
          ? req.body.short_description.trim()
          : current.short_description,
        req.body.description !== undefined ? req.body.description.trim() : current.description,
        req.body.thumbnail_url !== undefined ? req.body.thumbnail_url.trim() : current.thumbnail_url,
        req.body.difficulty_level !== undefined ? req.body.difficulty_level : current.difficulty_level,
        req.body.estimated_duration !== undefined
          ? req.body.estimated_duration.trim()
          : current.estimated_duration,
        JSON.stringify(
          req.body.learning_objectives !== undefined
            ? req.body.learning_objectives
            : current.learning_objectives
        ),
        req.body.prerequisites !== undefined ? req.body.prerequisites.trim() : current.prerequisites,
        req.body.certificate_eligibility !== undefined
          ? req.body.certificate_eligibility.trim()
          : current.certificate_eligibility,
        req.body.is_published !== undefined ? Boolean(req.body.is_published) : current.is_published,
        req.body.is_featured !== undefined ? Boolean(req.body.is_featured) : current.is_featured,
        courseId
      ]
    );

    return sendSuccess(res, 200, 'Course updated successfully', result.rows[0]);
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/courses/:id
 */
async function deleteCourse(req, res, next) {
  try {
    const courseId = req.params.id;
    const deleted = await db.query('DELETE FROM courses WHERE id = $1 RETURNING id, title', [courseId]);
    if (deleted.rows.length === 0) {
      throw new AppError(404, 'Course not found.', 'RESOURCE_NOT_FOUND');
    }
    return sendSuccess(res, 200, 'Course deleted successfully', deleted.rows[0]);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse
};
