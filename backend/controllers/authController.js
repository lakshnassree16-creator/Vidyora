const { sendSuccess } = require('../utils/apiResponse');
const { AppError } = require('../middleware/errorHandler');
const { extractBearerToken } = require('../middleware/authMiddleware');
const {
  verifySupabaseToken,
  syncLearnerProfile,
  getProfileSummary,
  updateLearnerProfile,
  enrollLearnerInCourse
} = require('../services/authService');

/**
 * GET /api/auth/config
 * Returns ONLY public Supabase client settings (URL + publishable/anon key).
 * SECURITY: Never returns SUPABASE_SERVICE_ROLE_KEY or database credentials.
 */
async function getPublicAuthConfig(req, res) {
  const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
  const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY || '').trim();

  return sendSuccess(res, 200, 'Public authentication configuration', {
    configured: Boolean(supabaseUrl && supabaseAnonKey),
    supabaseUrl: supabaseUrl || null,
    supabaseAnonKey: supabaseAnonKey || null
  });
}

/**
 * GET /api/auth/me
 * Returns the verified authenticated user profile attached by requireAuth.
 */
async function getCurrentUser(req, res) {
  return sendSuccess(res, 200, 'Authenticated user retrieved', {
    id: req.user.id,
    auth_user_id: req.user.auth_user_id,
    full_name: req.user.full_name,
    email: req.user.email,
    role: req.user.role,
    avatar_url: req.user.avatar_url || null,
    bio: req.user.bio || null,
    email_verified: Boolean(req.user.email_verified),
    created_at: req.user.created_at
  });
}

/**
 * GET /api/auth/profile
 * Returns full student profile, learning progress statistics, and earned certificates.
 */
async function getProfile(req, res, next) {
  try {
    const summary = await getProfileSummary(req.user.id);
    return sendSuccess(res, 200, 'Profile retrieved successfully', summary);
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/auth/profile
 * Updates only permitted profile fields for the authenticated student.
 * SECURITY: Rejects attempts to tamper with privileged fields like role or auth_user_id.
 */
async function updateProfile(req, res, next) {
  try {
    if (
      req.body.role !== undefined ||
      req.body.auth_user_id !== undefined ||
      req.body.id !== undefined
    ) {
      throw new AppError(
        403,
        'Privileged account fields (role, id, auth_user_id) cannot be modified by students.',
        'FORBIDDEN_FIELD_UPDATE'
      );
    }

    const updated = await updateLearnerProfile(req.user.id, req.body);
    return sendSuccess(res, 200, 'Profile updated successfully', updated);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/verify-session
 * Verifies an access token from Authorization Bearer header or body.access_token
 * against Supabase Auth and returns the verified student identity.
 */
async function verifySession(req, res, next) {
  try {
    const bearer = extractBearerToken(req);
    const token =
      bearer || (req.body && typeof req.body.access_token === 'string' ? req.body.access_token : null);

    if (!token) {
      throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
    }

    const authUser = await verifySupabaseToken(token);
    const learner = await syncLearnerProfile(authUser);

    return sendSuccess(res, 200, 'Authentication verified', {
      id: learner.id,
      auth_user_id: learner.auth_user_id,
      full_name: learner.full_name,
      email: learner.email,
      role: learner.role,
      email_verified: Boolean(learner.email_verified)
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/enroll
 * Enrolls the authenticated student (derived from verified token) into a course.
 */
async function enrollInCourse(req, res, next) {
  try {
    const courseId = Number(req.body.course_id);
    if (!Number.isInteger(courseId) || courseId <= 0) {
      throw new AppError(400, 'Valid positive integer course_id is required.', 'VALIDATION_ERROR');
    }

    const result = await enrollLearnerInCourse(req.user.id, courseId);
    return sendSuccess(
      res,
      result.already_enrolled ? 200 : 201,
      result.already_enrolled
        ? 'You are already enrolled in this course.'
        : 'Enrolled in course successfully.',
      result
    );
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getPublicAuthConfig,
  getCurrentUser,
  getProfile,
  updateProfile,
  verifySession,
  enrollInCourse
};
