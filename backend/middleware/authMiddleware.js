const { sendError } = require('../utils/apiResponse');
const { verifySupabaseToken, syncLearnerProfile } = require('../services/authService');

/**
 * Extracts a Bearer token from the Authorization header.
 * Never logs or persists the token value.
 */
function extractBearerToken(req) {
  const authHeader = req.headers.authorization || req.headers.Authorization;
  if (!authHeader || typeof authHeader !== 'string') {
    return null;
  }
  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    return null;
  }
  return parts[1];
}

/**
 * Authentication Middleware (Strict)
 * Verifies the Supabase access token server-side, maps the verified auth user
 * to their PostgreSQL learner record, and attaches req.user & req.authUser.
 *
 * SECURITY:
 * - Never trusts user IDs, emails, or roles sent in request bodies or query strings.
 * - Rejects missing, invalid, or expired tokens with HTTP 401.
 */
async function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return sendError(res, 401, 'Authentication required', 'UNAUTHORIZED');
    }

    const authUser = await verifySupabaseToken(token);
    const learner = await syncLearnerProfile(authUser);

    req.authUser = authUser;
    req.user = learner;
    return next();
  } catch (err) {
    if (err && err.statusCode === 401) {
      return sendError(res, 401, err.message, err.errorCode || 'UNAUTHORIZED');
    }
    return next(err);
  }
}

/**
 * Optional Authentication Middleware
 * Attaches req.user when a valid Bearer token is provided; leaves req.user = null
 * for anonymous requests on public endpoints.
 */
async function optionalAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      req.user = null;
      req.authUser = null;
      return next();
    }

    const authUser = await verifySupabaseToken(token);
    const learner = await syncLearnerProfile(authUser);
    req.authUser = authUser;
    req.user = learner;
    return next();
  } catch {
    req.user = null;
    req.authUser = null;
    return next();
  }
}

module.exports = {
  extractBearerToken,
  requireAuth,
  optionalAuth
};
