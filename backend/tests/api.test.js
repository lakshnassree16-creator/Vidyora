const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

process.env.NODE_ENV = 'test';

const db = require('../config/database');
const {
  evaluateModuleAssessment,
  evaluateFinalExam,
  normalizeCodeAnswer
} = require('../services/scoringService');
const { generateCertificatePdfBuffer } = require('../services/certificateService');
const { generateCertificateId } = require('../utils/generateCertificateId');
const app = require('../app');

test('generateCertificateId produces VID-YYYY-XXXXXXXX format', () => {
  const id1 = generateCertificateId();
  const id2 = generateCertificateId();
  assert.match(id1, /^VID-\d{4}-[A-F0-9]{8}$/);
  assert.notEqual(id1, id2);
});

test('scoringService evaluates module assessments including coding puzzles safely', () => {
  const questions = [
    {
      id: 1,
      question_type: 'conceptual',
      question_text: 'What does HTML stand for?',
      explanation: 'HyperText Markup Language',
      points: 1,
      options: [
        { option_label: 'A', option_text: 'HyperText Markup Language', is_correct: true },
        { option_label: 'B', option_text: 'Home Tool Language', is_correct: false }
      ]
    },
    {
      id: 2,
      question_type: 'coding_puzzle',
      question_text: 'Write HTML5 doctype',
      expected_code_answer: '<!DOCTYPE html>',
      explanation: 'Standard doctype',
      points: 1,
      options: [
        { option_label: 'A', option_text: '<!DOCTYPE html>', is_correct: true },
        { option_label: 'B', option_text: '<html5>', is_correct: false }
      ]
    }
  ];

  // Test typed normalized code answer + MCQ answer
  const passEval = evaluateModuleAssessment(
    questions,
    { 1: 'A', 2: '  <!doctype   html>  ' },
    60
  );
  assert.equal(passEval.score, 2);
  assert.equal(passEval.percentage, 100);
  assert.equal(passEval.passed, true);

  const failEval = evaluateModuleAssessment(questions, { 1: 'B', 2: 'wrong()' }, 60);
  assert.equal(failEval.score, 0);
  assert.equal(failEval.passed, false);
  assert.equal(normalizeCodeAnswer('let x = 5;'), 'let x=5');
});

test('scoringService enforces 100-mark final exam and 60-mark passing rule', () => {
  const exam = { total_marks: 100, passing_marks: 60 };
  const examQuestions = Array.from({ length: 50 }, (_, i) => ({
    id: i + 1,
    question_text: `Q${i + 1}`,
    correct_option: 'A',
    explanation: 'Exp',
    marks: 2
  }));

  // 30 correct = 60/100 -> PASS
  const passAnswers = {};
  for (let i = 1; i <= 30; i += 1) passAnswers[i] = 'A';
  for (let i = 31; i <= 50; i += 1) passAnswers[i] = 'B';

  const passRes = evaluateFinalExam(exam, examQuestions, passAnswers);
  assert.equal(passRes.marks_obtained, 60);
  assert.equal(passRes.passed, true);
  assert.equal(passRes.status, 'PASS');

  // 29 correct = 58/100 -> FAIL
  const failAnswers = {};
  for (let i = 1; i <= 29; i += 1) failAnswers[i] = 'A';
  for (let i = 30; i <= 49; i += 1) failAnswers[i] = 'B';

  const failRes = evaluateFinalExam(exam, examQuestions, failAnswers);
  assert.equal(failRes.marks_obtained, 58);
  assert.equal(failRes.passed, false);
  assert.equal(failRes.status, 'FAIL');
  assert.equal(failRes.unanswered_count, 1);
});

test('certificateService generates valid Landscape A4 PDF buffer with QR code', async () => {
  const buffer = await generateCertificatePdfBuffer({
    certificate_id: 'VID-2026-TEST1234',
    learner_name: 'Lakshna Sree',
    course_title: 'SQL and PostgreSQL',
    final_score: 88,
    issued_at: new Date().toISOString(),
    verification_url: 'http://localhost:5500/verify-certificate.html?id=VID-2026-TEST1234'
  });
  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.length > 5000);
  assert.equal(buffer.subarray(0, 5).toString('utf8'), '%PDF-');
});

test('API validation, error handling, 404, and mocked DB routes behave cleanly', async () => {
  // 1. Unknown API endpoint -> 404 consistent JSON
  const res404 = await request(app).get('/api/unknown-route');
  assert.equal(res404.status, 404);
  assert.equal(res404.body.success, false);
  assert.equal(res404.body.error, 'ENDPOINT_NOT_FOUND');

  // 2. Invalid ID parameter -> 400 INVALID_ID
  const resBadId = await request(app).get('/api/courses/not-a-number');
  assert.equal(resBadId.status, 400);
  assert.equal(resBadId.body.success, false);
  assert.equal(resBadId.body.error, 'INVALID_ID');

  // 3. Invalid JSON body -> 400 INVALID_JSON (on public POST route /api/contact)
  const resBadJson = await request(app)
    .post('/api/contact')
    .set('Content-Type', 'application/json')
    .send('{bad-json');
  assert.equal(resBadJson.status, 400);
  assert.equal(resBadJson.body.error, 'INVALID_JSON');

  // 4. Unauthenticated admin POST /api/courses -> 401 UNAUTHORIZED
  const resUnauthCourse = await request(app)
    .post('/api/courses')
    .send({ title: 'AB' });
  assert.equal(resUnauthCourse.status, 401);
  assert.equal(resUnauthCourse.body.error, 'UNAUTHORIZED');

  // 5. Health check, categories, courses, feedback & verify with mocked DB query
  const origQuery = db.query;
  db.query = async (sql, params) => {
    if (sql.includes('SELECT 1')) return { rows: [{ '?column?': 1 }] };
    if (sql.includes('FROM categories cat')) {
      return {
        rows: [
          { id: 1, name: 'Web Development', slug: 'web-development', course_count: 2 }
        ]
      };
    }
    if (sql.includes('COUNT(DISTINCT c.id) AS total')) {
      return { rows: [{ total: '7' }] };
    }
    if (sql.includes('FROM courses c') && sql.includes('LIMIT $1 OFFSET $2')) {
      assert.equal(params[0], 6);
      assert.equal(params[1], 0);
      return {
        rows: [
          { id: 1, title: 'Web Development Fundamentals', category_name: 'Web Development', module_count: 8, lesson_count: 16 }
        ]
      };
    }
    if (sql.includes('FROM course_feedback cf')) {
      return {
        rows: [
          { id: 1, course_id: 1, reviewer_name: 'Aarav Sharma (Sample Review)', rating: 5, is_sample: true }
        ]
      };
    }
    if (sql.includes('SELECT id FROM courses WHERE id = $1')) {
      return Number(params[0]) === 1 ? { rows: [{ id: 1 }] } : { rows: [] };
    }
    if (sql.includes('INSERT INTO course_feedback')) {
      return {
        rows: [
          { id: 5, course_id: params[0], reviewer_name: params[2], rating: params[4], comment: params[5], is_sample: false }
        ]
      };
    }
    if (sql.includes('certificates')) {
      return {
        rows: [
          {
            certificate_id: 'VID-2026-ABCD1234',
            learner_name: 'Sample Learner',
            course_title: 'Python Programming',
            final_score: 84,
            issued_at: '2026-12-07T00:00:00.000Z',
            verification_url: 'http://localhost:5500/verify-certificate.html?id=VID-2026-ABCD1234',
            is_valid: true
          }
        ]
      };
    }
    return { rows: [] };
  };

  try {
    const healthRes = await request(app).get('/api/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.body.success, true);
    assert.equal(healthRes.body.data.database, 'CONNECTED');

    const catRes = await request(app).get('/api/categories');
    assert.equal(catRes.status, 200);
    assert.equal(catRes.body.success, true);
    assert.equal(catRes.body.data.length, 1);

    const coursesRes = await request(app).get('/api/courses?limit=6');
    assert.equal(coursesRes.status, 200);
    assert.equal(coursesRes.body.success, true);
    assert.equal(coursesRes.body.meta.limit, 6);
    assert.equal(coursesRes.body.meta.totalItems, 7);

    const fbRes = await request(app).get('/api/feedback');
    assert.equal(fbRes.status, 200);
    assert.equal(fbRes.body.success, true);
    assert.equal(fbRes.body.data.length, 1);

    const badFbQuery = await request(app).get('/api/feedback?courseId=abc');
    assert.equal(badFbQuery.status, 400);
    assert.equal(badFbQuery.body.error, 'INVALID_ID');

    const missingCourseFb = await request(app)
      .post('/api/feedback')
      .send({ course_id: 999, reviewer_name: 'Tester', rating: 5, comment: 'Great course!' });
    assert.equal(missingCourseFb.status, 404);
    assert.equal(missingCourseFb.body.error, 'COURSE_NOT_FOUND');

    const postFbRes = await request(app)
      .post('/api/feedback')
      .send({ course_id: 1, reviewer_name: 'Tester', rating: 5, comment: 'Great structured modules!' });
    assert.equal(postFbRes.status, 201);
    assert.equal(postFbRes.body.success, true);

    // Public verify omits private email and returns verified score
    const verifyRes = await request(app).get('/api/certificates/verify/VID-2026-ABCD1234');
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.valid, true);
    assert.equal(verifyRes.body.data.final_score, 84);
    assert.equal(verifyRes.body.data.email, undefined);
  } finally {
    db.query = origQuery;
  }
});
