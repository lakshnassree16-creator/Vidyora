/**
 * Safe server-side scoring engine for module assessments and 100-mark final examinations.
 * Never evaluates untrusted user code with eval(); uses strict answer-key and normalized pattern matching.
 */

function shuffleArray(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function normalizeCodeAnswer(str) {
  if (typeof str !== 'string') return '';
  return str
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*([();,:{}[\]=<>+\-*/])\s*/g, '$1')
    .replace(/;+$/, '')
    .toLowerCase();
}

/**
 * Evaluate a module assessment attempt on the server.
 * @param {Array} questions - DB rows joined with options
 * @param {Object} submittedAnswers - { [questionId]: "A" | "code string" }
 * @param {number} passingScore - Percentage threshold (default 60)
 */
function evaluateModuleAssessment(questions, submittedAnswers, passingScore = 60) {
  let correctCount = 0;
  let earnedPoints = 0;
  let totalPoints = 0;
  const review = [];

  for (const q of questions) {
    const points = Number(q.points) || 1;
    totalPoints += points;

    const rawAnswer = submittedAnswers[String(q.id)] ?? submittedAnswers[q.id];
    const submitted = typeof rawAnswer === 'string' ? rawAnswer.trim() : '';

    const correctOptionObj = (q.options || []).find((opt) => opt.is_correct === true);
    const correctLabel = correctOptionObj ? correctOptionObj.option_label : null;

    let isCorrect = false;

    if (q.question_type === 'coding_puzzle' && q.expected_code_answer) {
      // Accept either the matching MCQ option label OR exact normalized code text
      if (correctLabel && submitted.toUpperCase() === correctLabel.toUpperCase()) {
        isCorrect = true;
      } else if (submitted.length > 0) {
        isCorrect = normalizeCodeAnswer(submitted) === normalizeCodeAnswer(q.expected_code_answer);
      }
    } else if (correctLabel) {
      isCorrect = submitted.toUpperCase() === correctLabel.toUpperCase();
    }

    if (isCorrect) {
      correctCount += 1;
      earnedPoints += points;
    }

    review.push({
      question_id: q.id,
      question_type: q.question_type,
      question_text: q.question_text,
      submitted_answer: submitted || null,
      correct_answer: correctLabel || q.expected_code_answer,
      correct_option_text: correctOptionObj ? correctOptionObj.option_text : q.expected_code_answer,
      is_correct: isCorrect,
      explanation: q.explanation
    });
  }

  const totalQuestions = questions.length;
  const percentage = totalPoints > 0 ? Number(((earnedPoints / totalPoints) * 100).toFixed(2)) : 0;
  const passed = percentage >= Number(passingScore);

  return {
    score: earnedPoints,
    total_points: totalPoints,
    total_questions: totalQuestions,
    correct_answers: correctCount,
    incorrect_answers: totalQuestions - correctCount,
    percentage,
    passing_score: Number(passingScore),
    passed,
    review
  };
}

/**
 * Evaluate a 100-mark final examination attempt on the server.
 * @param {Object} exam - final_exams row
 * @param {Array} examQuestions - exam_questions rows
 * @param {Object} submittedAnswers - { [examQuestionId]: "A" | "B" | "C" | "D" }
 */
function evaluateFinalExam(exam, examQuestions, submittedAnswers) {
  const totalQuestions = examQuestions.length;
  const marksPerQuestion =
    totalQuestions > 0 ? Number((Number(exam.total_marks) / totalQuestions).toFixed(4)) : 2;

  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;
  const review = [];

  for (const eq of examQuestions) {
    const rawAns = submittedAnswers[String(eq.id)] ?? submittedAnswers[eq.id];
    const selected = typeof rawAns === 'string' ? rawAns.trim().toUpperCase() : '';
    const expected = String(eq.correct_option).trim().toUpperCase();

    const isUnanswered = selected === '';
    const isCorrect = !isUnanswered && selected === expected;

    if (isUnanswered) {
      unansweredCount += 1;
    } else if (isCorrect) {
      correctCount += 1;
    } else {
      incorrectCount += 1;
    }

    review.push({
      question_id: eq.id,
      question_text: eq.question_text,
      selected_option: selected || null,
      correct_option: expected,
      is_correct: isCorrect,
      explanation: eq.explanation
    });
  }

  const totalMarks = Number(exam.total_marks);
  const marksObtained = Math.min(
    totalMarks,
    Math.round(correctCount * marksPerQuestion * 100) / 100
  );
  const percentage = totalMarks > 0 ? Number(((marksObtained / totalMarks) * 100).toFixed(2)) : 0;
  const passingMarks = Number(exam.passing_marks);
  const passed = marksObtained >= passingMarks;

  return {
    total_marks: totalMarks,
    marks_obtained: marksObtained,
    percentage,
    passing_marks: passingMarks,
    correct_count: correctCount,
    incorrect_count: incorrectCount,
    unanswered_count: unansweredCount,
    total_questions: totalQuestions,
    passed,
    status: passed ? 'PASS' : 'FAIL',
    review
  };
}

module.exports = {
  shuffleArray,
  normalizeCodeAnswer,
  evaluateModuleAssessment,
  evaluateFinalExam
};
