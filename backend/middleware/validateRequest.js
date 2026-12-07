const { sendError } = require('../utils/apiResponse');

/**
 * Validate positive integer route parameters (e.g. :id, :courseId, :moduleId).
 */
function validateIntParam(paramName) {
  return (req, res, next) => {
    const raw = req.params[paramName];
    if (!/^\d+$/.test(String(raw)) || Number(raw) <= 0) {
      return sendError(
        res,
        400,
        `Invalid ${paramName}: must be a positive integer.`,
        'INVALID_ID'
      );
    }
    req.params[paramName] = Number(raw);
    return next();
  };
}

/**
 * Run a validator function that returns an array of error detail strings.
 */
function validateBody(validatorFn) {
  return (req, res, next) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return sendError(res, 400, 'Request body must be a JSON object.', 'INVALID_REQUEST_BODY');
    }
    const errors = validatorFn(req.body, req);
    if (errors && errors.length > 0) {
      return sendError(res, 400, errors[0], 'VALIDATION_ERROR', errors);
    }
    return next();
  };
}

module.exports = {
  validateIntParam,
  validateBody
};
