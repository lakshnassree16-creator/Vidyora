const db = require('../config/database');
const { sendSuccess } = require('../utils/apiResponse');
const { AppError } = require('../middleware/errorHandler');
const { shuffleArray, evaluateFinalExam } = require('../services/scoringService');
const { checkCertificateEligibility } = require('../services/progressService');

/**
 * GET /api/exams/:courseId
 * Returns final exam metadata + randomized questions WITHOUT correct_option or explanation.
 */
async function getCourseFinalExam(req, res, next) {
  try {
    const courseId = req.params.courseId;
    const examRes = await db.query(
      `SELECT fe.*, c.title AS course_title
       FROM final_exams fe
       INNER JOIN courses c ON c.id = fe.course_id
       WHERE fe.course_id = $1`,
      [courseId]
    );

    if (examRes.rows.length === 0) {
      throw new AppError(404, 'Final examination not found for this course.', 'RESOURCE_NOT_FOUND');
    }

    const exam = examRes.rows[0];

    // Authenticated learner attempts check (derived strictly from verified token)
    let attemptsUsed = 0;
    const countLearnerId = req.user ? req.user.id : null;
    if (countLearnerId) {
      const countRes = await db.query(
        'SELECT COUNT(*)::int AS cnt FROM exam_attempts WHERE learner_id = $1 AND exam_id = $2',
        [countLearnerId, exam.id]
      );
      attemptsUsed = Number(countRes.rows[0].cnt || 0);
    }

    // Retrieve questions WITHOUT answer keys or explanations
    const qRes = await db.query(
      `SELECT id, exam_id, question_type, question_text, code_snippet, options, marks
       FROM exam_questions
       WHERE exam_id = $1`,
      [exam.id]
    );

    const shuffledQuestions = shuffleArray(qRes.rows)
      .slice(0, exam.question_count)
      .map((q) => ({
        ...q,
        // Randomize option display order while keeping each option's immutable key intact
        options: Array.isArray(q.options) ? shuffleArray(q.options) : []
      }));

    return sendSuccess(res, 200, 'Final examination retrieved successfully', {
      exam: {
        id: exam.id,
        course_id: exam.course_id,
        course_title: exam.course_title,
        title: exam.title,
        description: exam.description,
        total_marks: exam.total_marks,
        passing_marks: exam.passing_marks,
        question_count: shuffledQuestions.length,
        configured_question_count: exam.question_count,
        marks_per_question: Number(exam.marks_per_question),
        duration_minutes: exam.duration_minutes,
        max_attempts: exam.max_attempts,
        attempts_used: attemptsUsed
      },
      questions: shuffledQuestions
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/exams/:courseId/submit
 * Strictly evaluates exam answers on the server against stored answer keys.
 */
async function submitFinalExam(req, res, next) {
  try {
    const courseId = req.params.courseId;
    const requestedLearnerId = req.body.learner_id !== undefined ? Number(req.body.learner_id) : null;
    if (
      requestedLearnerId !== null &&
      requestedLearnerId !== req.user.id &&
      req.user.role !== 'admin'
    ) {
      throw new AppError(403, 'Cannot submit examination for another student.', 'FORBIDDEN');
    }
    const learnerId = req.user.id;
    const submittedAnswers = req.body.answers;
    const questionIds = Array.isArray(req.body.question_ids)
      ? req.body.question_ids.map(Number).filter((id) => Number.isInteger(id) && id > 0)
      : null;

    const learnerRes = await db.query('SELECT id, full_name, email FROM learners WHERE id = $1', [
      learnerId
    ]);
    if (learnerRes.rows.length === 0) {
      throw new AppError(404, 'Learner not found.', 'LEARNER_NOT_FOUND');
    }
    const learner = learnerRes.rows[0];

    const examRes = await db.query(
      `SELECT fe.*, c.title AS course_title
       FROM final_exams fe
       INNER JOIN courses c ON c.id = fe.course_id
       WHERE fe.course_id = $1`,
      [courseId]
    );
    if (examRes.rows.length === 0) {
      throw new AppError(404, 'Final examination not found for this course.', 'RESOURCE_NOT_FOUND');
    }
    const exam = examRes.rows[0];

    // Enforce max_attempts (0 = unlimited)
    const countRes = await db.query(
      'SELECT COUNT(*)::int AS cnt FROM exam_attempts WHERE learner_id = $1 AND exam_id = $2',
      [learnerId, exam.id]
    );
    const attemptsUsed = Number(countRes.rows[0].cnt || 0);
    if (exam.max_attempts > 0 && attemptsUsed >= exam.max_attempts) {
      throw new AppError(
        403,
        `Maximum exam attempts (${exam.max_attempts}) reached for this course.`,
        'MAX_EXAM_ATTEMPTS_REACHED'
      );
    }

    let qRes;
    if (questionIds && questionIds.length > 0) {
      qRes = await db.query(
        'SELECT * FROM exam_questions WHERE exam_id = $1 AND id = ANY($2::int[])',
        [exam.id, questionIds]
      );
    } else {
      qRes = await db.query(
        'SELECT * FROM exam_questions WHERE exam_id = $1 ORDER BY id ASC LIMIT $2',
        [exam.id, exam.question_count]
      );
    }

    if (qRes.rows.length === 0) {
      throw new AppError(400, 'No valid examination questions found to grade.', 'EMPTY_EXAM');
    }

    const evaluation = evaluateFinalExam(exam, qRes.rows, submittedAnswers);
    const attemptNumber = attemptsUsed + 1;

    const savedAttempt = await db.withTransaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO exam_attempts
           (learner_id, exam_id, course_id, total_marks, marks_obtained, percentage,
            correct_count, incorrect_count, unanswered_count, passed, submitted_answers, attempt_number, started_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, $13)
         RETURNING *`,
        [
          learnerId,
          exam.id,
          courseId,
          evaluation.total_marks,
          evaluation.marks_obtained,
          evaluation.percentage,
          evaluation.correct_count,
          evaluation.incorrect_count,
          evaluation.unanswered_count,
          evaluation.passed,
          JSON.stringify(submittedAnswers),
          attemptNumber,
          req.body.started_at ? new Date(req.body.started_at) : null
        ]
      );

      // Ensure enrollment exists
      await client.query(
        `INSERT INTO enrollments (learner_id, course_id, status)
         VALUES ($1, $2, 'in_progress')
         ON CONFLICT (learner_id, course_id) DO NOTHING`,
        [learnerId, courseId]
      );

      return inserted.rows[0];
    });

    // Check full certificate eligibility (lessons + module assessments + passing exam >= 60)
    const eligibility = await checkCertificateEligibility(learnerId, courseId);

    return sendSuccess(res, 200, 'Final examination evaluated successfully', {
      attempt_id: savedAttempt.id,
      attempt_number: attemptNumber,
      max_attempts: exam.max_attempts,
      student_name: learner.full_name,
      course_id: courseId,
      course_name: exam.course_title,
      examination_date: savedAttempt.submitted_at,
      total_marks: evaluation.total_marks,
      marks_obtained: evaluation.marks_obtained,
      percentage: evaluation.percentage,
      passing_marks: evaluation.passing_marks,
      passed: evaluation.passed,
      status: evaluation.status,
      correct_answers: evaluation.correct_count,
      incorrect_answers: evaluation.incorrect_count,
      unanswered: evaluation.unanswered_count,
      certificate_eligible: eligibility.eligible,
      certificate_eligibility_reasons: eligibility.reasons,
      review: evaluation.review
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/results/:learnerId
 * Returns all exam attempts and module assessment attempts for a learner.
 */
async function getLearnerResults(req, res, next) {
  try {
    const learnerId = req.params.learnerId;
    const learnerRes = await db.query('SELECT id, full_name, email FROM learners WHERE id = $1', [
      learnerId
    ]);
    if (learnerRes.rows.length === 0) {
      throw new AppError(404, 'Learner not found.', 'RESOURCE_NOT_FOUND');
    }

    const examAttemptsRes = await db.query(
      `SELECT ea.*, c.title AS course_title, fe.title AS exam_title, fe.passing_marks
       FROM exam_attempts ea
       INNER JOIN courses c ON c.id = ea.course_id
       INNER JOIN final_exams fe ON fe.id = ea.exam_id
       WHERE ea.learner_id = $1
       ORDER BY ea.submitted_at DESC`,
      [learnerId]
    );

    const assessmentAttemptsRes = await db.query(
      `SELECT aa.*, a.title AS assessment_title, cm.title AS module_title, cm.course_id, c.title AS course_title
       FROM assessment_attempts aa
       INNER JOIN assessments a ON a.id = aa.assessment_id
       INNER JOIN course_modules cm ON cm.id = a.module_id
       INNER JOIN courses c ON c.id = cm.course_id
       WHERE aa.learner_id = $1
       ORDER BY aa.submitted_at DESC`,
      [learnerId]
    );

    return sendSuccess(res, 200, 'Learner results retrieved successfully', {
      learner: learnerRes.rows[0],
      exam_attempts: examAttemptsRes.rows,
      assessment_attempts: assessmentAttemptsRes.rows
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/exams/:courseId (Admin demo config update)
 */
async function updateExamConfig(req, res, next) {
  try {
    const courseId = req.params.courseId;
    const existingRes = await db.query('SELECT * FROM final_exams WHERE course_id = $1', [courseId]);
    if (existingRes.rows.length === 0) {
      throw new AppError(404, 'Final exam configuration not found.', 'RESOURCE_NOT_FOUND');
    }

    const cur = existingRes.rows[0];
    const qCount = req.body.question_count !== undefined ? Number(req.body.question_count) : cur.question_count;
    const totalMarks = req.body.total_marks !== undefined ? Number(req.body.total_marks) : cur.total_marks;
    const marksPerQ = Number((totalMarks / qCount).toFixed(2));

    const updated = await db.query(
      `UPDATE final_exams
       SET title = $1,
           description = $2,
           total_marks = $3,
           passing_marks = $4,
           question_count = $5,
           marks_per_question = $6,
           duration_minutes = $7,
           max_attempts = $8,
           updated_at = NOW()
       WHERE course_id = $9
       RETURNING *`,
      [
        req.body.title !== undefined ? req.body.title.trim() : cur.title,
        req.body.description !== undefined ? req.body.description.trim() : cur.description,
        totalMarks,
        req.body.passing_marks !== undefined ? Number(req.body.passing_marks) : cur.passing_marks,
        qCount,
        marksPerQ,
        req.body.duration_minutes !== undefined ? Number(req.body.duration_minutes) : cur.duration_minutes,
        req.body.max_attempts !== undefined ? Number(req.body.max_attempts) : cur.max_attempts,
        courseId
      ]
    );

    return sendSuccess(res, 200, 'Final exam configuration updated successfully', updated.rows[0]);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/exams/:courseId/questions (Admin demo listing)
 */
async function listExamQuestionsAdmin(req, res, next) {
  try {
    const courseId = req.params.courseId;
    const examRes = await db.query('SELECT id, title FROM final_exams WHERE course_id = $1', [courseId]);
    if (examRes.rows.length === 0) {
      throw new AppError(404, 'Final exam not found.', 'RESOURCE_NOT_FOUND');
    }

    const qRes = await db.query(
      'SELECT * FROM exam_questions WHERE exam_id = $1 ORDER BY id DESC',
      [examRes.rows[0].id]
    );
    return sendSuccess(res, 200, 'Exam questions retrieved', qRes.rows);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/exams/:courseId/questions (Admin demo add question)
 */
async function addExamQuestion(req, res, next) {
  try {
    const courseId = req.params.courseId;
    const examRes = await db.query('SELECT id FROM final_exams WHERE course_id = $1', [courseId]);
    if (examRes.rows.length === 0) {
      throw new AppError(404, 'Final exam not found.', 'RESOURCE_NOT_FOUND');
    }

    const inserted = await db.query(
      `INSERT INTO exam_questions (exam_id, question_type, question_text, code_snippet, options, correct_option, explanation, marks)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)
       RETURNING *`,
      [
        examRes.rows[0].id,
        req.body.question_type || 'conceptual',
        req.body.question_text.trim(),
        req.body.code_snippet || null,
        JSON.stringify(req.body.options),
        req.body.correct_option.trim().toUpperCase(),
        req.body.explanation.trim(),
        req.body.marks ? Number(req.body.marks) : 2
      ]
    );

    return sendSuccess(res, 201, 'Exam question added successfully', inserted.rows[0]);
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/exams/questions/:questionId
 */
async function deleteExamQuestion(req, res, next) {
  try {
    const deleted = await db.query(
      'DELETE FROM exam_questions WHERE id = $1 RETURNING id',
      [req.params.questionId]
    );
    if (deleted.rows.length === 0) {
      throw new AppError(404, 'Exam question not found.', 'RESOURCE_NOT_FOUND');
    }
    return sendSuccess(res, 200, 'Exam question deleted successfully', deleted.rows[0]);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getCourseFinalExam,
  submitFinalExam,
  getLearnerResults,
  updateExamConfig,
  listExamQuestionsAdmin,
  addExamQuestion,
  deleteExamQuestion
};
