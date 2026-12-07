const db = require('../config/database');

/**
 * Compute detailed course progress for a learner across mandatory modules,
 * lessons, module assessments, and final exam attempts.
 */
async function getCourseProgressSummary(learnerId, courseId, client = db) {
  // 1. Mandatory lessons vs completed lessons
  const lessonsRes = await client.query(
    `SELECT
       COUNT(l.id) FILTER (WHERE cm.is_mandatory = TRUE) AS mandatory_lessons,
       COUNT(l.id) AS total_lessons,
       COUNT(lp.id) FILTER (WHERE lp.is_completed = TRUE AND cm.is_mandatory = TRUE) AS completed_mandatory_lessons,
       COUNT(lp.id) FILTER (WHERE lp.is_completed = TRUE) AS completed_lessons
     FROM course_modules cm
     LEFT JOIN lessons l ON l.module_id = cm.id
     LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.learner_id = $1
     WHERE cm.course_id = $2`,
    [learnerId, courseId]
  );

  // 2. Mandatory module assessments vs passed assessments
  const assessRes = await client.query(
    `SELECT
       cm.id AS module_id,
       cm.title AS module_title,
       cm.is_mandatory,
       a.id AS assessment_id,
       a.passing_score,
       COALESCE(MAX(aa.percentage), 0) AS best_percentage,
       COALESCE(BOOL_OR(aa.passed), FALSE) AS has_passed
     FROM course_modules cm
     INNER JOIN assessments a ON a.module_id = cm.id
     LEFT JOIN assessment_attempts aa ON aa.assessment_id = a.id AND aa.learner_id = $1
     WHERE cm.course_id = $2
     GROUP BY cm.id, cm.title, cm.is_mandatory, a.id, a.passing_score
     ORDER BY cm.module_order ASC`,
    [learnerId, courseId]
  );

  // 3. Best final exam attempt for the course
  const examRes = await client.query(
    `SELECT ea.*, fe.passing_marks, fe.total_marks
     FROM final_exams fe
     LEFT JOIN exam_attempts ea ON ea.exam_id = fe.id AND ea.learner_id = $1
     WHERE fe.course_id = $2
     ORDER BY ea.marks_obtained DESC NULLS LAST, ea.submitted_at DESC NULLS LAST
     LIMIT 1`,
    [learnerId, courseId]
  );

  const lRow = lessonsRes.rows[0] || {};
  const totalLessons = Number(lRow.total_lessons || 0);
  const completedLessons = Number(lRow.completed_lessons || 0);
  const mandatoryLessons = Number(lRow.mandatory_lessons || 0);
  const completedMandatoryLessons = Number(lRow.completed_mandatory_lessons || 0);

  const assessments = assessRes.rows.map((r) => ({
    module_id: r.module_id,
    module_title: r.module_title,
    assessment_id: r.assessment_id,
    is_mandatory: r.is_mandatory,
    best_percentage: Number(r.best_percentage),
    has_passed: Boolean(r.has_passed)
  }));

  const mandatoryAssessments = assessments.filter((a) => a.is_mandatory);
  const passedMandatoryAssessments = mandatoryAssessments.filter((a) => a.has_passed).length;

  const bestExamRow = examRes.rows[0] && examRes.rows[0].id ? examRes.rows[0] : null;
  const passingMarks = examRes.rows[0] ? Number(examRes.rows[0].passing_marks || 60) : 60;
  const bestExamScore = bestExamRow ? Number(bestExamRow.marks_obtained) : null;
  const passedFinalExam = Boolean(bestExamRow && bestExamRow.passed && bestExamScore >= passingMarks);

  const lessonCompletionPercent =
    totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

  return {
    total_lessons: totalLessons,
    completed_lessons: completedLessons,
    mandatory_lessons: mandatoryLessons,
    completed_mandatory_lessons: completedMandatoryLessons,
    lesson_completion_percent: lessonCompletionPercent,
    mandatory_assessments_total: mandatoryAssessments.length,
    mandatory_assessments_passed: passedMandatoryAssessments,
    assessments,
    best_exam_attempt: bestExamRow
      ? {
          id: bestExamRow.id,
          marks_obtained: Number(bestExamRow.marks_obtained),
          total_marks: Number(bestExamRow.total_marks),
          percentage: Number(bestExamRow.percentage),
          passed: Boolean(bestExamRow.passed),
          submitted_at: bestExamRow.submitted_at
        }
      : null,
    passing_marks: passingMarks,
    passed_final_exam: passedFinalExam
  };
}

/**
 * Verify all certificate issuance rules:
 * 1. Mandatory modules/lessons completed
 * 2. Required module assessments passed
 * 3. Final exam score >= passing marks (60/100)
 */
async function checkCertificateEligibility(learnerId, courseId, client = db) {
  const summary = await getCourseProgressSummary(learnerId, courseId, client);
  const reasons = [];

  if (summary.mandatory_lessons > 0 && summary.completed_mandatory_lessons < summary.mandatory_lessons) {
    reasons.push(
      `Complete all mandatory lessons (${summary.completed_mandatory_lessons}/${summary.mandatory_lessons} completed).`
    );
  }

  if (
    summary.mandatory_assessments_total > 0 &&
    summary.mandatory_assessments_passed < summary.mandatory_assessments_total
  ) {
    reasons.push(
      `Pass all mandatory module assessments (${summary.mandatory_assessments_passed}/${summary.mandatory_assessments_total} passed).`
    );
  }

  if (!summary.passed_final_exam) {
    if (!summary.best_exam_attempt) {
      reasons.push(`Complete the final examination and score at least ${summary.passing_marks}/100.`);
    } else {
      reasons.push(
        `Final exam score must be at least ${summary.passing_marks}/100 (best score: ${summary.best_exam_attempt.marks_obtained}/100).`
      );
    }
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    summary
  };
}

module.exports = {
  getCourseProgressSummary,
  checkCertificateEligibility
};
