const QUESTION_TYPES = [
  'conceptual',
  'output_prediction',
  'code_identification',
  'logical_reasoning',
  'coding_puzzle'
];

function validateAssessmentPayload(body, req) {
  const errors = [];
  const isUpdate = req.method === 'PUT';

  if (!isUpdate) {
    const moduleId = Number(body.module_id);
    if (!Number.isInteger(moduleId) || moduleId <= 0) {
      errors.push('Valid positive integer module_id is required.');
    }
  }

  if (!isUpdate || body.title !== undefined) {
    if (typeof body.title !== 'string' || body.title.trim().length < 3 || body.title.trim().length > 220) {
      errors.push('Assessment title must be between 3 and 220 characters.');
    }
  }

  if (body.passing_score !== undefined) {
    const pass = Number(body.passing_score);
    if (!Number.isInteger(pass) || pass < 1 || pass > 100) {
      errors.push('passing_score must be an integer between 1 and 100.');
    }
  }

  if (body.max_attempts !== undefined) {
    const attempts = Number(body.max_attempts);
    if (!Number.isInteger(attempts) || attempts < 0 || attempts > 100) {
      errors.push('max_attempts must be an integer between 0 and 100 (0 for unlimited).');
    }
  }

  if (body.time_limit_minutes !== undefined) {
    const mins = Number(body.time_limit_minutes);
    if (!Number.isInteger(mins) || mins < 1 || mins > 180) {
      errors.push('time_limit_minutes must be between 1 and 180.');
    }
  }

  if (body.questions !== undefined) {
    if (!Array.isArray(body.questions) || body.questions.length === 0) {
      errors.push('questions must be a non-empty array when provided.');
    } else {
      body.questions.forEach((q, idx) => {
        if (!q.question_text || typeof q.question_text !== 'string') {
          errors.push(`Question ${idx + 1}: question_text is required.`);
        }
        if (q.question_type && !QUESTION_TYPES.includes(q.question_type)) {
          errors.push(`Question ${idx + 1}: invalid question_type.`);
        }
        if (!Array.isArray(q.options) || q.options.length < 2) {
          errors.push(`Question ${idx + 1}: at least 2 options are required.`);
        } else {
          const correctCount = q.options.filter((o) => o.is_correct === true).length;
          if (correctCount !== 1 && !q.expected_code_answer) {
            errors.push(`Question ${idx + 1}: exactly one option must have is_correct: true.`);
          }
        }
      });
    }
  }

  return errors;
}

function validateAssessmentSubmission(body, req) {
  const errors = [];
  if (body.learner_id !== undefined && (!Number.isInteger(Number(body.learner_id)) || Number(body.learner_id) <= 0)) {
    errors.push('learner_id must be a positive integer when provided.');
  }
  if (!req || !req.user) {
    const learnerId = Number(body.learner_id);
    if (!Number.isInteger(learnerId) || learnerId <= 0) {
      errors.push('Valid learner_id is required.');
    }
  }
  if (!body.answers || typeof body.answers !== 'object' || Array.isArray(body.answers)) {
    errors.push('answers must be an object mapping questionId to selected option or code answer.');
  }
  return errors;
}

module.exports = {
  validateAssessmentPayload,
  validateAssessmentSubmission
};
