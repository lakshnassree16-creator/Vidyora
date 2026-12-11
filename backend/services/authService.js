const { createClient } = require('@supabase/supabase-js');
const sanitizeHtml = require('sanitize-html');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

let cachedClient = null;
let testClientOverride = null;

/**
 * Allows automated tests to inject a deterministic mock Supabase client
 * without altering production verification behavior.
 */
function setSupabaseClientOverride(mockClient) {
  testClientOverride = mockClient;
}

/**
 * Returns a server-only Supabase client configured with service-role (preferred)
 * or anon key for verifying user access tokens against Supabase Auth.
 * SECURITY: Never expose SUPABASE_SERVICE_ROLE_KEY to the frontend.
 */
function getSupabaseServerClient() {
  if (testClientOverride) {
    return testClientOverride;
  }
  if (cachedClient) {
    return cachedClient;
  }

  const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
  const serverKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (!supabaseUrl || !serverKey) {
    throw new AppError(
      503,
      'Supabase Authentication is not configured on the server.',
      'AUTH_NOT_CONFIGURED'
    );
  }

  cachedClient = createClient(supabaseUrl, serverKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    }
  });

  return cachedClient;
}

/**
 * Verifies a Supabase JWT access token directly with Supabase Auth.
 * SECURITY: Never logs tokens, never trusts client-decoded JWT payloads without verification.
 * @param {string} accessToken
 */
async function verifySupabaseToken(accessToken) {
  if (!accessToken || typeof accessToken !== 'string' || accessToken.trim().length < 20) {
    throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
  }

  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser(accessToken.trim());

  if (error || !data || !data.user) {
    const msg = (error && error.message ? error.message : '').toLowerCase();
    if (msg.includes('expired') || msg.includes('jwt expired')) {
      throw new AppError(401, 'Your session has expired. Please log in again.', 'TOKEN_EXPIRED');
    }
    throw new AppError(401, 'Invalid or revoked authentication token.', 'INVALID_TOKEN');
  }

  return data.user;
}

/**
 * Sanitizes plain text input (strips any HTML tags).
 */
function cleanPlainText(value) {
  if (typeof value !== 'string') return '';
  return sanitizeHtml(value, { allowedTags: [], allowedAttributes: {} }).trim();
}

/**
 * Synchronizes a verified Supabase Auth user with the PostgreSQL learners table.
 * SECURITY: Role is always controlled by the database (defaults to 'student')
 * and is never accepted from client payloads or user_metadata.
 * @param {Object} authUser - Verified user object returned by Supabase Auth
 */
async function syncLearnerProfile(authUser) {
  const authUserId = authUser.id;
  const normalizedEmail = String(authUser.email || '').trim().toLowerCase();
  const emailVerified = Boolean(authUser.email_confirmed_at);

  const metaName = cleanPlainText(
    (authUser.user_metadata && authUser.user_metadata.full_name) || ''
  );
  const fallbackName = normalizedEmail ? normalizedEmail.split('@')[0] : 'Vidyora Learner';
  const resolvedName = (metaName.length >= 3 ? metaName : fallbackName).slice(0, 150);

  if (!authUserId || !normalizedEmail) {
    throw new AppError(401, 'Verified account is missing required identity fields.', 'INVALID_TOKEN');
  }

  const existingByAuth = await db.query(
    `SELECT id, auth_user_id, full_name, email, role, avatar_url, bio, email_verified, last_login_at, created_at, updated_at
     FROM learners
     WHERE auth_user_id = $1`,
    [authUserId]
  );

  if (existingByAuth.rows.length > 0) {
    const row = existingByAuth.rows[0];
    const updated = await db.query(
      `UPDATE learners
       SET email = $1,
           email_verified = $2,
           last_login_at = NOW()
       WHERE id = $3
       RETURNING id, auth_user_id, full_name, email, role, avatar_url, bio, email_verified, last_login_at, created_at, updated_at`,
      [normalizedEmail, emailVerified, row.id]
    );
    return updated.rows[0];
  }

  // Safely link an existing pre-auth Task 3 learner by email or create a new student record
  const synced = await db.query(
    `INSERT INTO learners (auth_user_id, full_name, email, role, email_verified, last_login_at)
     VALUES ($1, $2, $3, 'student', $4, NOW())
     ON CONFLICT (email) DO UPDATE
     SET auth_user_id = COALESCE(learners.auth_user_id, EXCLUDED.auth_user_id),
         email_verified = EXCLUDED.email_verified,
         last_login_at = NOW(),
         updated_at = NOW()
     RETURNING id, auth_user_id, full_name, email, role, avatar_url, bio, email_verified, last_login_at, created_at, updated_at`,
    [authUserId, resolvedName, normalizedEmail, emailVerified]
  );

  return synced.rows[0];
}

/**
 * Fetches complete student profile plus learning metrics and earned certificates.
 */
async function getProfileSummary(learnerId) {
  const profileRes = await db.query(
    `SELECT id, auth_user_id, full_name, email, role, avatar_url, bio, email_verified, last_login_at, created_at, updated_at
     FROM learners
     WHERE id = $1`,
    [learnerId]
  );

  if (profileRes.rows.length === 0) {
    throw new AppError(404, 'Student profile not found.', 'RESOURCE_NOT_FOUND');
  }

  const [enrollStatsRes, lessonStatsRes, certsRes] = await Promise.all([
    db.query(
      `SELECT
         COUNT(*)::int AS enrolled_courses,
         COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_courses
       FROM enrollments
       WHERE learner_id = $1`,
      [learnerId]
    ),
    db.query(
      `SELECT
         COUNT(DISTINCT l.id)::int AS total_enrolled_lessons,
         COUNT(DISTINCT lp.lesson_id) FILTER (WHERE lp.is_completed = TRUE)::int AS completed_lessons
       FROM enrollments e
       INNER JOIN course_modules cm ON cm.course_id = e.course_id
       INNER JOIN lessons l ON l.module_id = cm.id
       LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.learner_id = e.learner_id
       WHERE e.learner_id = $1`,
      [learnerId]
    ),
    db.query(
      `SELECT cert.certificate_id, cert.course_id, cert.course_title, cert.final_score, cert.issued_at, cert.verification_url
       FROM certificates cert
       WHERE cert.learner_id = $1 AND cert.is_valid = TRUE
       ORDER BY cert.issued_at DESC`,
      [learnerId]
    )
  ]);

  const enrollStats = enrollStatsRes.rows[0] || { enrolled_courses: 0, completed_courses: 0 };
  const lessonStats = lessonStatsRes.rows[0] || { total_enrolled_lessons: 0, completed_lessons: 0 };
  const totalLessons = Number(lessonStats.total_enrolled_lessons || 0);
  const completedLessons = Number(lessonStats.completed_lessons || 0);
  const overallProgressPercent =
    totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

  return {
    profile: profileRes.rows[0],
    stats: {
      enrolled_courses: Number(enrollStats.enrolled_courses || 0),
      completed_courses: Math.max(
        Number(enrollStats.completed_courses || 0),
        certsRes.rows.length
      ),
      in_progress_courses: Math.max(
        0,
        Number(enrollStats.enrolled_courses || 0) -
          Math.max(Number(enrollStats.completed_courses || 0), certsRes.rows.length)
      ),
      completed_lessons: completedLessons,
      total_enrolled_lessons: totalLessons,
      overall_progress_percent: overallProgressPercent,
      certificates_earned: certsRes.rows.length
    },
    certificates: certsRes.rows
  };
}

/**
 * Updates only permitted non-privileged student profile fields.
 * SECURITY: Explicitly ignores/rejects role, id, auth_user_id, and email changes.
 */
async function updateLearnerProfile(learnerId, payload) {
  const existingRes = await db.query(
    'SELECT id, full_name, bio, avatar_url FROM learners WHERE id = $1',
    [learnerId]
  );
  if (existingRes.rows.length === 0) {
    throw new AppError(404, 'Student profile not found.', 'RESOURCE_NOT_FOUND');
  }

  const current = existingRes.rows[0];
  let fullName = current.full_name;
  let bio = current.bio;
  let avatarUrl = current.avatar_url;

  if (payload.full_name !== undefined) {
    fullName = cleanPlainText(payload.full_name).replace(/\s+/g, ' ');
    if (fullName.length < 3 || fullName.length > 80) {
      throw new AppError(400, 'Full name must be between 3 and 80 characters.', 'VALIDATION_ERROR');
    }
  }

  if (payload.bio !== undefined) {
    bio = payload.bio === null ? null : cleanPlainText(payload.bio).slice(0, 500);
  }

  if (payload.avatar_url !== undefined) {
    if (payload.avatar_url === null || String(payload.avatar_url).trim() === '') {
      avatarUrl = null;
    } else {
      const candidate = String(payload.avatar_url).trim();
      try {
        const parsed = new URL(candidate);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          throw new Error('Invalid protocol');
        }
        avatarUrl = candidate.slice(0, 500);
      } catch {
        throw new AppError(
          400,
          'Avatar URL must be a valid http:// or https:// image link.',
          'VALIDATION_ERROR'
        );
      }
    }
  }

  const updated = await db.query(
    `UPDATE learners
     SET full_name = $1,
         bio = $2,
         avatar_url = $3,
         updated_at = NOW()
     WHERE id = $4
     RETURNING id, auth_user_id, full_name, email, role, avatar_url, bio, email_verified, last_login_at, created_at, updated_at`,
    [fullName, bio, avatarUrl, learnerId]
  );

  return updated.rows[0];
}

/**
 * Enrolls an authenticated student in a published course without duplicating rows.
 */
async function enrollLearnerInCourse(learnerId, courseId) {
  const courseCheck = await db.query(
    'SELECT id, title, is_published FROM courses WHERE id = $1',
    [courseId]
  );
  if (courseCheck.rows.length === 0 || !courseCheck.rows[0].is_published) {
    throw new AppError(404, 'Course not found or unavailable for enrollment.', 'COURSE_NOT_FOUND');
  }

  const existing = await db.query(
    'SELECT * FROM enrollments WHERE learner_id = $1 AND course_id = $2',
    [learnerId, courseId]
  );
  if (existing.rows.length > 0) {
    return {
      enrollment: existing.rows[0],
      course: courseCheck.rows[0],
      already_enrolled: true
    };
  }

  const inserted = await db.query(
    `INSERT INTO enrollments (learner_id, course_id, status)
     VALUES ($1, $2, 'in_progress')
     RETURNING *`,
    [learnerId, courseId]
  );

  return {
    enrollment: inserted.rows[0],
    course: courseCheck.rows[0],
    already_enrolled: false
  };
}

module.exports = {
  setSupabaseClientOverride,
  getSupabaseServerClient,
  verifySupabaseToken,
  syncLearnerProfile,
  getProfileSummary,
  updateLearnerProfile,
  enrollLearnerInCourse
};
