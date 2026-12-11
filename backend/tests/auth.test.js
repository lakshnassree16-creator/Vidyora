const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://example-project.supabase.co';
process.env.SUPABASE_ANON_KEY = 'example-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'example-service-role-key-never-exposed';

const db = require('../config/database');
const authService = require('../services/authService');
const app = require('../app');

const STUDENT_TOKEN = 'valid-student-jwt-token-1234567890';
const ADMIN_TOKEN = 'valid-admin-jwt-token-1234567890';
const EXPIRED_TOKEN = 'expired-jwt-token-1234567890';
const INVALID_TOKEN = 'invalid-jwt-token-1234567890';

function installMocks() {
  const origQuery = db.query;

  authService.setSupabaseClientOverride({
    auth: {
      async getUser(token) {
        if (token === STUDENT_TOKEN) {
          return {
            data: {
              user: {
                id: '11111111-1111-1111-1111-111111111111',
                email: 'student@vidyora.test',
                email_confirmed_at: '2026-12-10T10:00:00.000Z',
                user_metadata: { full_name: 'Asha Student', role: 'admin' }
              }
            },
            error: null
          };
        }
        if (token === ADMIN_TOKEN) {
          return {
            data: {
              user: {
                id: '22222222-2222-2222-2222-222222222222',
                email: 'admin@vidyora.test',
                email_confirmed_at: '2026-12-10T10:00:00.000Z',
                user_metadata: { full_name: 'Admin User' }
              }
            },
            error: null
          };
        }
        if (token === EXPIRED_TOKEN) {
          return { data: { user: null }, error: { message: 'JWT expired' } };
        }
        return { data: { user: null }, error: { message: 'Invalid token' } };
      }
    }
  });

  db.query = async (sql, params = []) => {
    if (sql.includes('SELECT id, auth_user_id, full_name, email, role') && sql.includes('WHERE auth_user_id = $1')) {
      if (params[0] === '11111111-1111-1111-1111-111111111111') {
        return {
          rows: [
            {
              id: 10,
              auth_user_id: params[0],
              full_name: 'Asha Student',
              email: 'student@vidyora.test',
              role: 'student',
              avatar_url: null,
              bio: null,
              email_verified: true,
              created_at: '2026-12-10T10:00:00.000Z'
            }
          ]
        };
      }
      if (params[0] === '22222222-2222-2222-2222-222222222222') {
        return {
          rows: [
            {
              id: 1,
              auth_user_id: params[0],
              full_name: 'Admin User',
              email: 'admin@vidyora.test',
              role: 'admin',
              avatar_url: null,
              bio: null,
              email_verified: true,
              created_at: '2026-12-10T10:00:00.000Z'
            }
          ]
        };
      }
      return { rows: [] };
    }

    if (sql.includes('UPDATE learners') && sql.includes('last_login_at = NOW()')) {
      const isStudent = params[2] === 10;
      return {
        rows: [
          {
            id: params[2],
            auth_user_id: isStudent
              ? '11111111-1111-1111-1111-111111111111'
              : '22222222-2222-2222-2222-222222222222',
            full_name: isStudent ? 'Asha Student' : 'Admin User',
            email: params[0],
            role: isStudent ? 'student' : 'admin',
            avatar_url: null,
            bio: null,
            email_verified: params[1],
            created_at: '2026-12-10T10:00:00.000Z'
          }
        ]
      };
    }

    if (sql.includes('SELECT id, full_name, bio, avatar_url FROM learners WHERE id = $1')) {
      return { rows: [{ id: params[0], full_name: 'Asha Student', bio: null, avatar_url: null }] };
    }

    if (sql.includes('UPDATE learners') && sql.includes('SET full_name = $1')) {
      return {
        rows: [
          {
            id: params[3],
            auth_user_id: '11111111-1111-1111-1111-111111111111',
            full_name: params[0],
            email: 'student@vidyora.test',
            role: 'student',
            avatar_url: params[2],
            bio: params[1],
            email_verified: true,
            created_at: '2026-12-10T10:00:00.000Z'
          }
        ]
      };
    }

    if (sql.includes('SELECT id, title, is_published FROM courses WHERE id = $1')) {
      return params[0] === 1
        ? { rows: [{ id: 1, title: 'Web Development Fundamentals', is_published: true }] }
        : { rows: [] };
    }

    if (sql.includes('SELECT * FROM enrollments WHERE learner_id = $1 AND course_id = $2')) {
      return { rows: [] };
    }

    if (sql.includes('INSERT INTO enrollments')) {
      return {
        rows: [{ id: 55, learner_id: params[0], course_id: params[1], status: 'in_progress' }]
      };
    }

    if (sql.includes('FROM enrollments e') && sql.includes('ORDER BY e.enrolled_at DESC')) {
      return { rows: [] };
    }

    if (sql.includes('FROM certificates') && sql.includes('UPPER(certificate_id)')) {
      return {
        rows: [
          {
            id: 7,
            certificate_id: 'VID-2026-OTHER123',
            learner_id: 99,
            course_id: 1,
            learner_name: 'Another Student',
            course_title: 'Web Development Fundamentals',
            final_score: 90,
            is_valid: true
          }
        ]
      };
    }

    if (sql.includes('FROM enrollments e') && sql.includes('LIMIT 50')) {
      return { rows: [] };
    }
    if (sql.includes('FROM exam_attempts ea') && sql.includes('LIMIT 50')) {
      return { rows: [] };
    }
    if (sql.includes('FROM assessment_attempts aa') && sql.includes('LIMIT 50')) {
      return { rows: [] };
    }

    return { rows: [] };
  };

  return () => {
    db.query = origQuery;
    authService.setSupabaseClientOverride(null);
  };
}

test('GET /api/auth/config exposes only public Supabase URL & anon key, never service-role secret', async () => {
  const res = await request(app).get('/api/auth/config');
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.data.supabaseUrl, 'https://example-project.supabase.co');
  assert.equal(res.body.data.supabaseAnonKey, 'example-anon-key');
  assert.equal(res.body.data.serviceRoleKey, undefined);
  assert.equal(JSON.stringify(res.body).includes('never-exposed'), false);
});

test('Protected routes reject unauthenticated, invalid, and expired tokens cleanly', async () => {
  const cleanup = installMocks();
  try {
    // Guest blocked from /api/auth/me, dashboard, enrollment, progress, assessment, exam, admin
    for (const [method, path] of [
      ['get', '/api/auth/me'],
      ['get', '/api/learners/10/dashboard'],
      ['post', '/api/auth/enroll'],
      ['post', '/api/progress'],
      ['post', '/api/assessments/1/submit'],
      ['get', '/api/exams/1'],
      ['post', '/api/exams/1/submit'],
      ['get', '/api/admin/overview'],
      ['post', '/api/courses']
    ]) {
      const r = await request(app)[method](path).send({});
      assert.equal(r.status, 401, `Expected 401 for ${method.toUpperCase()} ${path}`);
      assert.equal(r.body.success, false);
      assert.equal(r.body.error, 'UNAUTHORIZED');
    }

    // Expired token -> 401 TOKEN_EXPIRED
    const expiredRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${EXPIRED_TOKEN}`);
    assert.equal(expiredRes.status, 401);
    assert.equal(expiredRes.body.error, 'TOKEN_EXPIRED');

    // Invalid token -> 401 INVALID_TOKEN
    const invalidRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${INVALID_TOKEN}`);
    assert.equal(invalidRes.status, 401);
    assert.equal(invalidRes.body.error, 'INVALID_TOKEN');
  } finally {
    cleanup();
  }
});

test('Verified student can verify session, update safe profile fields, and enroll; cannot escalate role or access other users/admin APIs', async () => {
  const cleanup = installMocks();
  try {
    // 1. /api/auth/verify-session verifies token and preserves DB role (ignores metadata role='admin')
    const verifyRes = await request(app)
      .post('/api/auth/verify-session')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`);
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.success, true);
    assert.equal(verifyRes.body.data.id, 10);
    assert.equal(verifyRes.body.data.role, 'student');

    // 2. Student cannot escalate role via PUT /api/auth/profile
    const roleTamperRes = await request(app)
      .put('/api/auth/profile')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`)
      .send({ full_name: 'Hacker', role: 'admin' });
    assert.equal(roleTamperRes.status, 403);
    assert.equal(roleTamperRes.body.error, 'FORBIDDEN_FIELD_UPDATE');

    // 3. Student can update permitted fields (full_name, bio)
    const updateRes = await request(app)
      .put('/api/auth/profile')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`)
      .send({ full_name: 'Asha R.', bio: 'Learning PostgreSQL and Express' });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.full_name, 'Asha R.');
    assert.equal(updateRes.body.data.role, 'student');

    // 4. Student can enroll in published course using verified token user ID
    const enrollRes = await request(app)
      .post('/api/auth/enroll')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`)
      .send({ course_id: 1 });
    assert.equal(enrollRes.status, 201);
    assert.equal(enrollRes.body.data.enrollment.learner_id, 10);

    // 5. Student CANNOT access another student's dashboard, progress, or results
    const otherDash = await request(app)
      .get('/api/learners/99/dashboard')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`);
    assert.equal(otherDash.status, 403);
    assert.equal(otherDash.body.error, 'FORBIDDEN');

    const otherCertDownload = await request(app)
      .get('/api/certificates/VID-2026-OTHER123/download')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`);
    assert.equal(otherCertDownload.status, 403);
    assert.equal(otherCertDownload.body.error, 'FORBIDDEN');

    // 6. Student CANNOT access admin endpoints
    const adminOverviewStudent = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`);
    assert.equal(adminOverviewStudent.status, 403);
    assert.equal(adminOverviewStudent.body.error, 'FORBIDDEN');

    const adminCreateCourseStudent = await request(app)
      .post('/api/courses')
      .set('Authorization', `Bearer ${STUDENT_TOKEN}`)
      .send({ title: 'Unauthorized Course' });
    assert.equal(adminCreateCourseStudent.status, 403);

    // 7. Verified Admin CAN access admin overview
    const adminOverviewRes = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${ADMIN_TOKEN}`);
    assert.equal(adminOverviewRes.status, 200);
    assert.equal(adminOverviewRes.body.success, true);
  } finally {
    cleanup();
  }
});
