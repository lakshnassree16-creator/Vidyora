const { sendError } = require('../utils/apiResponse');

class AppError extends Error {
  constructor(statusCode, message, errorCode = 'BAD_REQUEST', details = null) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.details = details;
    this.isOperational = true;
  }
}

function notFoundHandler(req, res) {
  return sendError(
    res,
    404,
    `API endpoint not found: ${req.method} ${req.originalUrl}`,
    'ENDPOINT_NOT_FOUND'
  );
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Handle malformed JSON request bodies
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, 400, 'Malformed JSON request body', 'INVALID_JSON');
  }

  // Known operational application errors
  if (err instanceof AppError || err.isOperational) {
    return sendError(
      res,
      err.statusCode || 400,
      err.message,
      err.errorCode || 'APPLICATION_ERROR',
      err.details || null
    );
  }

  // PostgreSQL error codes
  if (err.code) {
    switch (err.code) {
      case '23505':
        return sendError(
          res,
          409,
          'A record with these unique details already exists.',
          'DUPLICATE_RESOURCE'
        );
      case '23503':
        return sendError(
          res,
          400,
          'Referenced parent or related record does not exist, or record is still in use.',
          'INVALID_RELATIONSHIP'
        );
      case '23502':
        return sendError(
          res,
          400,
          'A required database field was missing.',
          'MISSING_REQUIRED_FIELD'
        );
      case '23514':
        return sendError(
          res,
          400,
          'Input values violate allowed range or format constraints.',
          'CONSTRAINT_VIOLATION'
        );
      case '22P02':
        return sendError(
          res,
          400,
          'Invalid identifier or parameter format.',
          'INVALID_PARAMETER_FORMAT'
        );
      case 'ECONNREFUSED':
      case 'ENOTFOUND':
      case 'ETIMEDOUT':
      case '57P01':
        return sendError(
          res,
          503,
          'Database service is temporarily unavailable. Please try again later.',
          'DATABASE_CONNECTION_ERROR'
        );
      default:
        break;
    }
  }

  // CORS origin rejection
  if (err.message && err.message.startsWith('CORS blocked')) {
    return sendError(res, 403, 'Origin not permitted by CORS policy.', 'CORS_FORBIDDEN');
  }

  // Log unexpected internal errors without exposing sensitive internals to clients
  if (process.env.NODE_ENV !== 'test') {
    console.error('[Unhandled Server Error]:', err.message);
  }

  return sendError(
    res,
    500,
    'An unexpected server error occurred. Please try again later.',
    'INTERNAL_SERVER_ERROR'
  );
}

module.exports = {
  AppError,
  notFoundHandler,
  errorHandler
};
