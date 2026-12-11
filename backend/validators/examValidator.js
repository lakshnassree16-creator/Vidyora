function validateExamSubmission(body, req) {
  const errors = [];
  if (body.learner_id !== undefined && (!Number.isInteger(Number(body.learner_id)) || Number(body.learner_id) <= 0)) {
    errors.push('learner_id must be a positive integer when provided.');
  }
  if (!req || !req.user) {
    const learnerId = Number(body.learner_id);
    if (!Number.isInteger(learnerId) || learnerId <= 0) {
      errors.push('Valid positive integer learner_id is required.');
    }
  }

  if (!body.answers || typeof body.answers !== 'object' || Array.isArray(body.answers)) {
    errors.push('answers must be an object mapping exam question IDs to selected option keys.');
  }

  if (body.started_at !== undefined && body.started_at !== null) {
    const dt = new Date(body.started_at);
    if (Number.isNaN(dt.getTime())) {
      errors.push('started_at must be a valid ISO timestamp.');
    }
  }

  return errors;
}

function validateExamConfig(body) {
  const errors = [];

  if (body.question_count !== undefined) {
    const qc = Number(body.question_count);
    if (!Number.isInteger(qc) || qc < 1 || qc > 200) {
      errors.push('question_count must be an integer between 1 and 200.');
    }
  }

  if (body.duration_minutes !== undefined) {
    const dur = Number(body.duration_minutes);
    if (!Number.isInteger(dur) || dur < 5 || dur > 300) {
      errors.push('duration_minutes must be between 5 and 300.');
    }
  }

  if (body.passing_marks !== undefined) {
    const pm = Number(body.passing_marks);
    if (!Number.isInteger(pm) || pm < 1 || pm > 100) {
      errors.push('passing_marks must be between 1 and 100.');
    }
  }

  if (body.max_attempts !== undefined) {
    const ma = Number(body.max_attempts);
    if (!Number.isInteger(ma) || ma < 0 || ma > 50) {
      errors.push('max_attempts must be between 0 and 50.');
    }
  }

  return errors;
}

function validateExamQuestionPayload(body) {
  const errors = [];
  if (!body.question_text || typeof body.question_text !== 'string' || body.question_text.trim().length < 5) {
    errors.push('question_text is required (minimum 5 characters).');
  }
  if (!Array.isArray(body.options) || body.options.length < 2) {
    errors.push('options array with at least 2 choices is required.');
  }
  if (!body.correct_option || typeof body.correct_option !== 'string') {
    errors.push('correct_option (e.g., "A") is required.');
  }
  if (!body.explanation || typeof body.explanation !== 'string') {
    errors.push('explanation is required.');
  }
  return errors;
}

function validateCertificateGeneratePayload(body, req) {
  const errors = [];
  const courseId = Number(body.course_id);

  if (body.learner_id !== undefined && (!Number.isInteger(Number(body.learner_id)) || Number(body.learner_id) <= 0)) {
    errors.push('learner_id must be a positive integer when provided.');
  }
  if (!req || !req.user) {
    const learnerId = Number(body.learner_id);
    if (!Number.isInteger(learnerId) || learnerId <= 0) {
      errors.push('Valid learner_id is required.');
    }
  }
  if (!Number.isInteger(courseId) || courseId <= 0) {
    errors.push('Valid course_id is required.');
  }
  return errors;
}

module.exports = {
  validateExamSubmission,
  validateExamConfig,
  validateExamQuestionPayload,
  validateCertificateGeneratePayload
};
