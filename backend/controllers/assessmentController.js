const db = require('../config/database');
const { sendSuccess } = require('../utils/apiResponse');
const { AppError } = require('../middleware/errorHandler');
const { evaluateModuleAssessment } = require('../services/scoringService');

async function fetchPublicAssessment(whereSql, param) {
  const assessRes = await db.query(
    `SELECT a.*, cm.course_id, cm.title AS module_title, cm.module_order, c.title AS course_title
     FROM assessments a
     INNER JOIN course_modules cm ON cm.id = a.module_id
     INNER JOIN courses c ON c.id = cm.course_id
     WHERE ${whereSql}`,
    [param]
  );

  if (assessRes.rows.length === 0) {
    throw new AppError(404, 'Assessment not found.', 'RESOURCE_NOT_FOUND');
  }

  const assessment = assessRes.rows[0];

  // Explicitly exclude expected_code_answer and explanation before submission
  const qRes = await db.query(
    `SELECT id, assessment_id, question_type, question_text, code_snippet, points, question_order
     FROM questions
     WHERE assessment_id = $1
     ORDER BY question_order ASC, id ASC`,
    [assessment.id]
  );

  const qIds = qRes.rows.map((q) => q.id);
  let optionsByQ = new Map();

  if (qIds.length > 0) {
    // Explicitly exclude is_correct from public GET responses
    const optRes = await db.query(
      `SELECT id, question_id, option_label, option_text
       FROM question_options
       WHERE question_id = ANY($1::int[])
       ORDER BY option_label ASC`,
      [qIds]
    );

    optionsByQ = optRes.rows.reduce((map, opt) => {
      if (!map.has(opt.question_id)) map.set(opt.question_id, []);
      map.get(opt.question_id).push(opt);
      return map;
    }, new Map());
  }

  const questions = qRes.rows.map((q) => ({
    ...q,
    options: optionsByQ.get(q.id) || []
  }));

  return {
    ...assessment,
    question_count: questions.length,
    questions
  };
}

/**
 * GET /api/assessments/:id
 */
async function getAssessmentById(req, res, next) {
  try {
    const data = await fetchPublicAssessment('a.id = $1', req.params.id);
    return sendSuccess(res, 200, 'Assessment retrieved successfully', data);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/modules/:moduleId/assessment
 */
async function getAssessmentByModule(req, res, next) {
  try {
    const data = await fetchPublicAssessment('a.module_id = $1', req.params.moduleId);
    return sendSuccess(res, 200, 'Module assessment retrieved successfully', data);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/assessments
 * Creates an assessment (and optional questions/options) inside a transaction.
 */
async function createAssessment(req, res, next) {
  try {
    const moduleId = Number(req.body.module_id);
    const modCheck = await db.query('SELECT id, title FROM course_modules WHERE id = $1', [moduleId]);
    if (modCheck.rows.length === 0) {
      throw new AppError(404, 'Module not found.', 'MODULE_NOT_FOUND');
    }

    const existingCheck = await db.query('SELECT id FROM assessments WHERE module_id = $1', [moduleId]);
    if (existingCheck.rows.length > 0) {
      throw new AppError(409, 'An assessment already exists for this module.', 'DUPLICATE_ASSESSMENT');
    }

    const created = await db.withTransaction(async (client) => {
      const insertAssess = await client.query(
        `INSERT INTO assessments (module_id, title, description, passing_score, max_attempts, time_limit_minutes)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
          moduleId,
          req.body.title.trim(),
          (req.body.description || `Assessment for ${modCheck.rows[0].title}`).trim(),
          req.body.passing_score !== undefined ? Number(req.body.passing_score) : 60,
          req.body.max_attempts !== undefined ? Number(req.body.max_attempts) : 5,
          req.body.time_limit_minutes !== undefined ? Number(req.body.time_limit_minutes) : 15
        ]
      );

      const assessment = insertAssess.rows[0];

      if (Array.isArray(req.body.questions)) {
        for (let i = 0; i < req.body.questions.length; i += 1) {
          const q = req.body.questions[i];
          const qInsert = await client.query(
            `INSERT INTO questions
               (assessment_id, question_type, question_text, code_snippet, explanation, expected_code_answer, points, question_order)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING id`,
            [
              assessment.id,
              q.question_type || 'conceptual',
              q.question_text.trim(),
              q.code_snippet || null,
              q.explanation || 'Review the corresponding lesson material for details.',
              q.expected_code_answer || null,
              q.points ? Number(q.points) : 1,
              q.question_order ? Number(q.question_order) : i + 1
            ]
          );

          const questionId = qInsert.rows[0].id;
          const labels = ['A', 'B', 'C', 'D'];
          for (let j = 0; j < q.options.length; j += 1) {
            const opt = q.options[j];
            await client.query(
              `INSERT INTO question_options (question_id, option_label, option_text, is_correct)
               VALUES ($1, $2, $3, $4)`,
              [
                questionId,
                (opt.option_label || labels[j]).toUpperCase(),
                opt.option_text.trim(),
                Boolean(opt.is_correct)
              ]
            );
          }
        }
      }

      return assessment;
    });

    return sendSuccess(res, 201, 'Assessment created successfully', created);
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/assessments/:id
 */
async function updateAssessment(req, res, next) {
  try {
    const assessmentId = req.params.id;
    const existingRes = await db.query('SELECT * FROM assessments WHERE id = $1', [assessmentId]);
    if (existingRes.rows.length === 0) {
      throw new AppError(404, 'Assessment not found.', 'RESOURCE_NOT_FOUND');
    }

    const current = existingRes.rows[0];
    const updated = await db.query(
      `UPDATE assessments
       SET title = $1,
           description = $2,
           passing_score = $3,
           max_attempts = $4,
           time_limit_minutes = $5,
           updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
      [
        req.body.title !== undefined ? req.body.title.trim() : current.title,
        req.body.description !== undefined ? req.body.description.trim() : current.description,
        req.body.passing_score !== undefined ? Number(req.body.passing_score) : current.passing_score,
        req.body.max_attempts !== undefined ? Number(req.body.max_attempts) : current.max_attempts,
        req.body.time_limit_minutes !== undefined
          ? Number(req.body.time_limit_minutes)
          : current.time_limit_minutes,
        assessmentId
      ]
    );

    return sendSuccess(res, 200, 'Assessment updated successfully', updated.rows[0]);
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/assessments/:id
 */
async function deleteAssessment(req, res, next) {
  try {
    const deleted = await db.query(
      'DELETE FROM assessments WHERE id = $1 RETURNING id, title',
      [req.params.id]
    );
    if (deleted.rows.length === 0) {
      throw new AppError(404, 'Assessment not found.', 'RESOURCE_NOT_FOUND');
    }
    return sendSuccess(res, 200, 'Assessment deleted successfully', deleted.rows[0]);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/assessments/:id/submit
 * Server-side grading & persistent attempt logging in PostgreSQL.
 */
async function submitAssessment(req, res, next) {
  try {
    const assessmentId = req.params.id;
    const requestedLearnerId = req.body.learner_id !== undefined ? Number(req.body.learner_id) : null;
    if (
      requestedLearnerId !== null &&
      requestedLearnerId !== req.user.id &&
      req.user.role !== 'admin'
    ) {
      throw new AppError(403, 'Cannot submit assessment for another student.', 'FORBIDDEN');
    }
    const learnerId = req.user.id;
    const submittedAnswers = req.body.answers;

    const learnerRes = await db.query('SELECT id, full_name FROM learners WHERE id = $1', [learnerId]);
    if (learnerRes.rows.length === 0) {
      throw new AppError(404, 'Learner not found.', 'LEARNER_NOT_FOUND');
    }

    const assessRes = await db.query('SELECT * FROM assessments WHERE id = $1', [assessmentId]);
    if (assessRes.rows.length === 0) {
      throw new AppError(404, 'Assessment not found.', 'RESOURCE_NOT_FOUND');
    }
    const assessment = assessRes.rows[0];

    // Check attempt limits (0 means unlimited)
    const countRes = await db.query(
      'SELECT COUNT(*)::int AS attempts_used FROM assessment_attempts WHERE learner_id = $1 AND assessment_id = $2',
      [learnerId, assessmentId]
    );
    const attemptsUsed = Number(countRes.rows[0].attempts_used || 0);
    if (assessment.max_attempts > 0 && attemptsUsed >= assessment.max_attempts) {
      throw new AppError(
        403,
        `Maximum assessment attempts (${assessment.max_attempts}) reached for this module.`,
        'MAX_ATTEMPTS_REACHED'
      );
    }

    const qRes = await db.query(
      `SELECT * FROM questions WHERE assessment_id = $1 ORDER BY question_order ASC, id ASC`,
      [assessmentId]
    );
    if (qRes.rows.length === 0) {
      throw new AppError(400, 'Assessment has no questions configured.', 'EMPTY_ASSESSMENT');
    }

    const qIds = qRes.rows.map((q) => q.id);
    const optRes = await db.query(
      'SELECT * FROM question_options WHERE question_id = ANY($1::int[]) ORDER BY option_label ASC',
      [qIds]
    );
    const optsMap = new Map();
    for (const o of optRes.rows) {
      if (!optsMap.has(o.question_id)) optsMap.set(o.question_id, []);
      optsMap.get(o.question_id).push(o);
    }

    const fullQuestions = qRes.rows.map((q) => ({
      ...q,
      options: optsMap.get(q.id) || []
    }));

    const evaluation = evaluateModuleAssessment(
      fullQuestions,
      submittedAnswers,
      assessment.passing_score
    );

    const attemptNumber = attemptsUsed + 1;

    const savedAttempt = await db.query(
      `INSERT INTO assessment_attempts
         (learner_id, assessment_id, score, total_questions, correct_answers, percentage, passed, submitted_answers, attempt_number)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)
       RETURNING *`,
      [
        learnerId,
        assessmentId,
        evaluation.score,
        evaluation.total_questions,
        evaluation.correct_answers,
        evaluation.percentage,
        evaluation.passed,
        JSON.stringify(submittedAnswers),
        attemptNumber
      ]
    );

    return sendSuccess(res, 200, 'Assessment graded and recorded successfully', {
      attempt: savedAttempt.rows[0],
      assessment_title: assessment.title,
      attempt_number: attemptNumber,
      max_attempts: assessment.max_attempts,
      ...evaluation
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAssessmentById,
  getAssessmentByModule,
  createAssessment,
  updateAssessment,
  deleteAssessment,
  submitAssessment
};
