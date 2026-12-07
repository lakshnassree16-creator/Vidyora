/**
 * Consistent JSON API response helpers across all Vidyora endpoints.
 */

function sendSuccess(res, statusCode, message, data = null, meta = null) {
  const payload = {
    success: true,
    message,
    data
  };
  if (meta) {
    payload.meta = meta;
  }
  return res.status(statusCode).json(payload);
}

function sendError(res, statusCode, message, errorCode = 'INTERNAL_ERROR', details = null) {
  const payload = {
    success: false,
    message,
    error: errorCode
  };
  if (details && details.length > 0) {
    payload.details = details;
  }
  return res.status(statusCode).json(payload);
}

module.exports = {
  sendSuccess,
  sendError
};
