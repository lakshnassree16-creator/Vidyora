const db = require('../config/database');
const { sendSuccess } = require('../utils/apiResponse');
const { AppError } = require('../middleware/errorHandler');
const { getCourseProgressSummary } = require('../services/progressService');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function toSlug(text) {
  return String(text)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

/**
 * POST /api/learners/identify
 * Pre-authentication Task 3 learner onboarding: creates or retrieves a learner by email,
 * updates display name if supplied, and optionally enrolls in a course.
 */
async function identifyLearner(req, res, next) {
  try {
    const fullName = typeof req.body.full_name === 'string' ? req.body.full_name.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const courseId = req.body.course_id ? Number(req.body.course_id) : null;

    if (fullName.length < 2 || fullName.length > 150) {
      throw new AppError(400, 'Full name must be between 2 and 150 characters.', 'VALIDATION_ERROR');
    }
    if (!EMAIL_REGEX.test(email)) {
      throw new AppError(400, 'A valid email address is required.', 'INVALID_EMAIL');
    }

    const result = await db.withTransaction(async (client) => {
      const learnerRes = await client.query(
        `INSERT INTO learners (full_name, email)
         VALUES ($1, $2)
         ON CONFLICT (email)
         DO UPDATE SET full_name = EXCLUDED.full_name, updated_at = NOW()
         RETURNING id, full_name, email, created_at`,
        [fullName, email]
      );

      const learner = learnerRes.rows[0];
      let enrollment = null;

      if (courseId && Number.isInteger(courseId) && courseId > 0) {
        const courseCheck = await client.query('SELECT id FROM courses WHERE id = $1', [courseId]);
        if (courseCheck.rows.length === 0) {
          throw new AppError(404, 'Course not found for enrollment.', 'COURSE_NOT_FOUND');
        }
        const enrollRes = await client.query(
          `INSERT INTO enrollments (learner_id, course_id, status)
           VALUES ($1, $2, 'in_progress')
           ON CONFLICT (learner_id, course_id) DO UPDATE SET learner_id = EXCLUDED.learner_id
           RETURNING *`,
          [learner.id, courseId]
        );
        enrollment = enrollRes.rows[0];
      }

      return { learner, enrollment };
    });

    return sendSuccess(res, 200, 'Learner profile active', result);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/progress
 * Marks a lesson as completed/incomplete and ensures course enrollment exists.
 */
async function saveLessonProgress(req, res, next) {
  try {
    const learnerId = Number(req.body.learner_id);
    const lessonId = Number(req.body.lesson_id);
    const isCompleted = req.body.is_completed !== undefined ? Boolean(req.body.is_completed) : true;

    if (!Number.isInteger(learnerId) || learnerId <= 0 || !Number.isInteger(lessonId) || lessonId <= 0) {
      throw new AppError(400, 'Valid positive integers learner_id and lesson_id are required.', 'VALIDATION_ERROR');
    }

    const learnerCheck = await db.query('SELECT id FROM learners WHERE id = $1', [learnerId]);
    if (learnerCheck.rows.length === 0) {
      throw new AppError(404, 'Learner not found.', 'LEARNER_NOT_FOUND');
    }

    const lessonCheck = await db.query(
      `SELECT l.id, cm.course_id
       FROM lessons l
       INNER JOIN course_modules cm ON cm.id = l.module_id
       WHERE l.id = $1`,
      [lessonId]
    );
    if (lessonCheck.rows.length === 0) {
      throw new AppError(404, 'Lesson not found.', 'LESSON_NOT_FOUND');
    }

    const courseId = lessonCheck.rows[0].course_id;

    const data = await db.withTransaction(async (client) => {
      // Ensure enrollment exists
      await client.query(
        `INSERT INTO enrollments (learner_id, course_id, status)
         VALUES ($1, $2, 'in_progress')
         ON CONFLICT (learner_id, course_id) DO NOTHING`,
        [learnerId, courseId]
      );

      const progressRes = await client.query(
        `INSERT INTO lesson_progress (learner_id, lesson_id, is_completed, completed_at, updated_at)
         VALUES ($1, $2, $3, NOW(), NOW())
         ON CONFLICT (learner_id, lesson_id)
         DO UPDATE SET is_completed = EXCLUDED.is_completed, updated_at = NOW()
         RETURNING *`,
        [learnerId, lessonId, isCompleted]
      );

      const summary = await getCourseProgressSummary(learnerId, courseId, client);
      return {
        progress: progressRes.rows[0],
        course_id: courseId,
        course_progress: summary
      };
    });

    return sendSuccess(res, 200, 'Lesson progress saved successfully', data);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/progress/:learnerId
 * Optionally filtered by ?courseId=1.
 */
async function getLearnerProgress(req, res, next) {
  try {
    const learnerId = req.params.learnerId;
    const learnerCheck = await db.query('SELECT id, full_name, email FROM learners WHERE id = $1', [
      learnerId
    ]);
    if (learnerCheck.rows.length === 0) {
      throw new AppError(404, 'Learner not found.', 'RESOURCE_NOT_FOUND');
    }

    const courseId = req.query.courseId ? Number(req.query.courseId) : null;

    const lessonProgressRes = await db.query(
      `SELECT lp.lesson_id, lp.is_completed, lp.completed_at, l.module_id, cm.course_id
       FROM lesson_progress lp
       INNER JOIN lessons l ON l.id = lp.lesson_id
       INNER JOIN course_modules cm ON cm.id = l.module_id
       WHERE lp.learner_id = $1 ${courseId ? 'AND cm.course_id = $2' : ''}`,
      courseId ? [learnerId, courseId] : [learnerId]
    );

    let courseSummary = null;
    if (courseId) {
      courseSummary = await getCourseProgressSummary(learnerId, courseId);
    }

    return sendSuccess(res, 200, 'Progress retrieved successfully', {
      learner: learnerCheck.rows[0],
      completed_lesson_ids: lessonProgressRes.rows
        .filter((r) => r.is_completed)
        .map((r) => r.lesson_id),
      lessons: lessonProgressRes.rows,
      course_summary: courseSummary
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/learners/:learnerId/dashboard
 */
async function getLearnerDashboard(req, res, next) {
  try {
    const learnerId = req.params.learnerId;
    const learnerRes = await db.query('SELECT id, full_name, email, created_at FROM learners WHERE id = $1', [
      learnerId
    ]);
    if (learnerRes.rows.length === 0) {
      throw new AppError(404, 'Learner not found.', 'RESOURCE_NOT_FOUND');
    }

    const enrollmentsRes = await db.query(
      `SELECT e.*, c.title, c.slug, c.thumbnail_url, c.difficulty_level, c.estimated_duration, cat.name AS category_name
       FROM enrollments e
       INNER JOIN courses c ON c.id = e.course_id
       INNER JOIN categories cat ON cat.id = c.category_id
       WHERE e.learner_id = $1
       ORDER BY e.enrolled_at DESC`,
      [learnerId]
    );

    const enrichedCourses = await Promise.all(
      enrollmentsRes.rows.map(async (enr) => {
        const summary = await getCourseProgressSummary(learnerId, enr.course_id);
        return {
          ...enr,
          ...summary
        };
      })
    );

    const recentAssessmentsRes = await db.query(
      `SELECT aa.*, a.title AS assessment_title, cm.title AS module_title, c.title AS course_title
       FROM assessment_attempts aa
       INNER JOIN assessments a ON a.id = aa.assessment_id
       INNER JOIN course_modules cm ON cm.id = a.module_id
       INNER JOIN courses c ON c.id = cm.course_id
       WHERE aa.learner_id = $1
       ORDER BY aa.submitted_at DESC
       LIMIT 10`,
      [learnerId]
    );

    const examsRes = await db.query(
      `SELECT ea.*, c.title AS course_title, fe.title AS exam_title
       FROM exam_attempts ea
       INNER JOIN courses c ON c.id = ea.course_id
       INNER JOIN final_exams fe ON fe.id = ea.exam_id
       WHERE ea.learner_id = $1
       ORDER BY ea.submitted_at DESC`,
      [learnerId]
    );

    const certsRes = await db.query(
      `SELECT cert.*, c.thumbnail_url
       FROM certificates cert
       INNER JOIN courses c ON c.id = cert.course_id
       WHERE cert.learner_id = $1
       ORDER BY cert.issued_at DESC`,
      [learnerId]
    );

    const totalEnrolled = enrichedCourses.length;
    const completedCourses = enrichedCourses.filter(
      (c) => c.status === 'completed' || certsRes.rows.some((cert) => cert.course_id === c.course_id)
    ).length;

    return sendSuccess(res, 200, 'Dashboard data retrieved successfully', {
      learner: learnerRes.rows[0],
      stats: {
        total_enrolled: totalEnrolled,
        completed_courses: completedCourses,
        in_progress_courses: Math.max(0, totalEnrolled - completedCourses),
        certificates_earned: certsRes.rows.length
      },
      enrolled_courses: enrichedCourses,
      recent_assessments: recentAssessmentsRes.rows,
      exam_scores: examsRes.rows,
      certificates: certsRes.rows
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/categories
 */
async function listCategories(req, res, next) {
  try {
    const result = await db.query(
      `SELECT cat.*, COUNT(c.id) FILTER (WHERE c.is_published = TRUE)::int AS course_count
       FROM categories cat
       LEFT JOIN courses c ON c.category_id = cat.id
       GROUP BY cat.id
       ORDER BY cat.id ASC`
    );
    return sendSuccess(res, 200, 'Categories retrieved successfully', result.rows);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/categories
 */
async function createCategory(req, res, next) {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (name.length < 2 || name.length > 100) {
      throw new AppError(400, 'Category name must be between 2 and 100 characters.', 'VALIDATION_ERROR');
    }

    const slug = toSlug(req.body.slug || name);
    const dupCheck = await db.query(
      'SELECT id FROM categories WHERE LOWER(name) = LOWER($1) OR slug = $2',
      [name, slug]
    );
    if (dupCheck.rows.length > 0) {
      throw new AppError(409, 'A category with this name or slug already exists.', 'DUPLICATE_CATEGORY');
    }

    const inserted = await db.query(
      `INSERT INTO categories (name, slug, description, icon)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [name, slug, req.body.description || '', req.body.icon || 'book-open']
    );

    return sendSuccess(res, 201, 'Category created successfully', inserted.rows[0]);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/feedback
 */
async function listFeedback(req, res, next) {
  try {
    let courseId = null;
    if (req.query.courseId !== undefined && req.query.courseId !== '') {
      if (!/^\d+$/.test(String(req.query.courseId)) || Number(req.query.courseId) <= 0) {
        throw new AppError(400, 'Invalid courseId query parameter: must be a positive integer.', 'INVALID_ID');
      }
      courseId = Number(req.query.courseId);
    }

    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const params = courseId ? [courseId, limit] : [limit];

    const result = await db.query(
      `SELECT cf.*, c.title AS course_title
       FROM course_feedback cf
       INNER JOIN courses c ON c.id = cf.course_id
       ${courseId ? 'WHERE cf.course_id = $1' : ''}
       ORDER BY cf.created_at DESC
       LIMIT ${courseId ? '$2' : '$1'}`,
      params
    );
    return sendSuccess(res, 200, 'Course feedback retrieved successfully', result.rows);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/feedback
 */
async function createFeedback(req, res, next) {
  try {
    const courseId = Number(req.body.course_id);
    const rating = Number(req.body.rating);
    const reviewerName = typeof req.body.reviewer_name === 'string' ? req.body.reviewer_name.trim() : '';
    const comment = typeof req.body.comment === 'string' ? req.body.comment.trim() : '';

    if (!Number.isInteger(courseId) || courseId <= 0) {
      throw new AppError(400, 'Valid course_id is required.', 'VALIDATION_ERROR');
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new AppError(400, 'rating must be an integer between 1 and 5.', 'VALIDATION_ERROR');
    }
    if (reviewerName.length < 2 || comment.length < 5) {
      throw new AppError(400, 'reviewer_name and comment are required.', 'VALIDATION_ERROR');
    }

    const courseCheck = await db.query('SELECT id FROM courses WHERE id = $1', [courseId]);
    if (courseCheck.rows.length === 0) {
      throw new AppError(404, 'Course not found for feedback submission.', 'COURSE_NOT_FOUND');
    }

    const inserted = await db.query(
      `INSERT INTO course_feedback (course_id, learner_id, reviewer_name, reviewer_role, rating, comment, is_sample)
       VALUES ($1, $2, $3, $4, $5, $6, FALSE)
       RETURNING *`,
      [
        courseId,
        req.body.learner_id ? Number(req.body.learner_id) : null,
        reviewerName,
        req.body.reviewer_role || 'Vidyora Learner',
        rating,
        comment
      ]
    );

    return sendSuccess(res, 201, 'Feedback submitted successfully', inserted.rows[0]);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/contact
 */
async function submitContactMessage(req, res, next) {
  try {
    const fullName = typeof req.body.full_name === 'string' ? req.body.full_name.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
    const subject = typeof req.body.subject === 'string' ? req.body.subject.trim() : '';
    const message = typeof req.body.message === 'string' ? req.body.message.trim() : '';

    if (fullName.length < 2) {
      throw new AppError(400, 'Full name is required.', 'VALIDATION_ERROR');
    }
    if (!EMAIL_REGEX.test(email)) {
      throw new AppError(400, 'Valid email address is required.', 'INVALID_EMAIL');
    }
    if (subject.length < 3 || message.length < 10) {
      throw new AppError(400, 'Subject and message (minimum 10 characters) are required.', 'VALIDATION_ERROR');
    }

    const inserted = await db.query(
      `INSERT INTO contact_messages (full_name, email, subject, message)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, email, subject, created_at`,
      [fullName, email, subject, message]
    );

    return sendSuccess(res, 201, 'Thank you! Your message has been received.', inserted.rows[0]);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/admin/overview (Local/Demo Task 3 Admin View)
 */
async function getAdminOverview(req, res, next) {
  try {
    const [enrollmentsRes, examScoresRes, assessmentsRes] = await Promise.all([
      db.query(
        `SELECT e.id, e.status, e.enrolled_at, l.full_name AS learner_name, l.email AS learner_email, c.title AS course_title
         FROM enrollments e
         INNER JOIN learners l ON l.id = e.learner_id
         INNER JOIN courses c ON c.id = e.course_id
         ORDER BY e.enrolled_at DESC
         LIMIT 50`
      ),
      db.query(
        `SELECT ea.id, ea.marks_obtained, ea.total_marks, ea.passed, ea.attempt_number, ea.submitted_at,
                l.full_name AS learner_name, c.title AS course_title
         FROM exam_attempts ea
         INNER JOIN learners l ON l.id = ea.learner_id
         INNER JOIN courses c ON c.id = ea.course_id
         ORDER BY ea.submitted_at DESC
         LIMIT 50`
      ),
      db.query(
        `SELECT aa.id, aa.percentage, aa.passed, aa.attempt_number, aa.submitted_at,
                l.full_name AS learner_name, a.title AS assessment_title
         FROM assessment_attempts aa
         INNER JOIN learners l ON l.id = aa.learner_id
         INNER JOIN assessments a ON a.id = aa.assessment_id
         ORDER BY aa.submitted_at DESC
         LIMIT 50`
      )
    ]);

    return sendSuccess(res, 200, 'Admin overview retrieved (Task 3 demo scope)', {
      enrollments: enrollmentsRes.rows,
      exam_scores: examScoresRes.rows,
      assessment_scores: assessmentsRes.rows
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  identifyLearner,
  saveLessonProgress,
  getLearnerProgress,
  getLearnerDashboard,
  listCategories,
  createCategory,
  listFeedback,
  createFeedback,
  submitContactMessage,
  getAdminOverview
};
