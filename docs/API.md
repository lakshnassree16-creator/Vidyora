# Vidyora REST API Documentation

Base URL (Local): `http://localhost:5000/api`  
Content-Type: `application/json`


## Standard Response Envelope

**Success Response**
```json
{
  "success": true,
  "message": "Courses retrieved successfully",
  "data": {}
}
```

**Error Response**
```json
{
  "success": false,
  "message": "Course not found.",
  "error": "RESOURCE_NOT_FOUND"
}
```

---

## 1. Health Check

### `GET /api/health`
Verifies Express API readiness and live PostgreSQL connectivity (`SELECT 1`).
- **Required Params:** None
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Vidyora API and PostgreSQL database are healthy",
  "data": {
    "status": "UP",
    "database": "CONNECTED",
    "environment": "development",
    "uptime_seconds": 42,
    "timestamp": "2026-12-07T07:00:00.000Z"
  }
}
```
- **Error Response (`503 Service Unavailable`):** `DATABASE_CONNECTION_ERROR`
- **cURL:**
```bash
curl http://localhost:5000/api/health
```

---

## 2. Courses CRUD (`/api/courses`)

### `GET /api/courses`
Lists published courses with pagination, search, category, difficulty, and sorting.
- **Query Parameters:** `page` (default `1`), `limit` (default `12`, max `50`), `search`, `category` (slug or ID), `difficulty` (`Beginner`|`Intermediate`|`Advanced`), `sort` (`featured`|`title_asc`|`title_desc`|`difficulty`|`newest`), `includeUnpublished` (`true` for admin demo)
- **Example Request:**
```bash
curl "http://localhost:5000/api/courses?category=web-development&difficulty=Beginner&page=1&limit=6"
```
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Courses retrieved successfully",
  "data": [
    {
      "id": 1,
      "category_id": 1,
      "category_name": "Web Development",
      "title": "Web Development Fundamentals",
      "difficulty_level": "Beginner",
      "estimated_duration": "16 Hours",
      "module_count": 8,
      "lesson_count": 16
    }
  ],
  "meta": {
    "page": 1,
    "limit": 6,
    "totalItems": 1,
    "totalPages": 1
  }
}
```

### `GET /api/courses/:id`
Retrieves full course details, structured modules, lesson summaries, final exam metadata, and feedback.
- **Path Params:** `id` (positive integer)
- **Error Responses:** `400 INVALID_ID`, `404 RESOURCE_NOT_FOUND`
- **cURL:**
```bash
curl http://localhost:5000/api/courses/1
```

### `POST /api/courses`
Creates a new course and initializes a default 100-mark final exam configuration inside a transaction.
- **Request Body:**
```json
{
  "category_id": 1,
  "title": "Node.js REST APIs",
  "short_description": "Build scalable REST APIs with Express and PostgreSQL.",
  "description": "Comprehensive course covering Express routing, middleware, PostgreSQL integration, and validation.",
  "difficulty_level": "Intermediate",
  "estimated_duration": "14 Hours",
  "thumbnail_url": "assets/images/courses/web-dev.svg",
  "learning_objectives": ["Build MVC REST APIs", "Write parameterized SQL queries"]
}
```
- **Success Response (`201 Created`):** Created course object.
- **Error Responses:** `400 VALIDATION_ERROR`, `409 DUPLICATE_COURSE`
- **cURL:**
```bash
curl -X POST http://localhost:5000/api/courses \
  -H "Content-Type: application/json" \
  -d '{"category_id":1,"title":"Node.js APIs","short_description":"Learn Express and PostgreSQL.","description":"Full backend API course with Node, Express, and PostgreSQL.","difficulty_level":"Intermediate","estimated_duration":"12 Hours"}'
```

### `PUT /api/courses/:id`
Updates an existing course's metadata or publication status.
- **Path Params:** `id`
- **cURL:**
```bash
curl -X PUT http://localhost:5000/api/courses/1 \
  -H "Content-Type: application/json" \
  -d '{"is_published":true,"estimated_duration":"18 Hours"}'
```

### `DELETE /api/courses/:id`
Deletes a course and cascades deletion to its modules, lessons, and assessments.
- **Path Params:** `id`
- **cURL:**
```bash
curl -X DELETE http://localhost:5000/api/courses/8
```

---

## 3. Modules CRUD (`/api/modules` & `/api/courses/:courseId/modules`)

### `GET /api/courses/:courseId/modules`
Lists all modules for a course ordered by `module_order`.
- **cURL:** `curl http://localhost:5000/api/courses/1/modules`

### `GET /api/modules/:id`
Retrieves a single module and its lessons.
- **cURL:** `curl http://localhost:5000/api/modules/1`

### `POST /api/modules`
Creates a module under an existing course.
- **Request Body:**
```json
{
  "course_id": 1,
  "title": "Deploying Static Frontends",
  "description": "Prepare and deploy web applications cleanly.",
  "module_order": 9,
  "is_mandatory": true
}
```
- **cURL:**
```bash
curl -X POST http://localhost:5000/api/modules \
  -H "Content-Type: application/json" \
  -d '{"course_id":1,"title":"Deployment Basics","description":"Hosting static sites cleanly."}'
```

### `PUT /api/modules/:id`
Updates module title, description, order, or mandatory status.

### `DELETE /api/modules/:id`
Deletes a module and its child lessons.

---

## 4. Lessons CRUD (`/api/lessons` & `/api/modules/:moduleId/lessons`)

### `GET /api/modules/:moduleId/lessons`
Lists sanitized lessons for a module with extracted `youtube_video_id`.
- **cURL:** `curl http://localhost:5000/api/modules/1/lessons`

### `GET /api/lessons/:id`
Retrieves a single sanitized lesson with parent module/course context.
- **cURL:** `curl http://localhost:5000/api/lessons/1`

### `POST /api/lessons`
Creates a lesson (supports YouTube URLs validated server-side and HTML content sanitized via `sanitize-html`).
- **Request Body:**
```json
{
  "module_id": 1,
  "title": "HTTP Headers Deep Dive",
  "description": "Inspect request and response headers.",
  "content_type": "mixed",
  "video_url": "https://www.youtube.com/watch?v=UB1O30fR-EE",
  "content_html": "<p>Headers carry metadata such as Content-Type.</p>",
  "code_example": "Content-Type: application/json",
  "estimated_minutes": 15
}
```
- **Error Responses:** `400 VALIDATION_ERROR` (invalid YouTube URL or missing fields), `404 MODULE_NOT_FOUND`

### `PUT /api/lessons/:id`
Updates an existing lesson and re-sanitizes HTML content.

### `DELETE /api/lessons/:id`
Deletes a lesson by ID.

---

## 5. Module Assessments (`/api/assessments`)

> **Security Rule:** `GET` endpoints never return `is_correct`, `expected_code_answer`, or `explanation` prior to submission.

### `GET /api/assessments/:id` (and `GET /api/modules/:moduleId/assessment`)
Returns assessment configuration and questions without answer keys.
- **cURL:** `curl http://localhost:5000/api/assessments/1`

### `POST /api/assessments`
Creates an assessment (with optional nested `questions` and `options`) inside a transaction.

### `PUT /api/assessments/:id`
Updates passing score, max attempts, time limit, title, or description.

### `DELETE /api/assessments/:id`
Deletes an assessment by ID.

### `POST /api/assessments/:id/submit`
Evaluates answers server-side (supports MCQs and safe normalized coding-puzzle validation without `eval()`), persists attempt in `assessment_attempts`, and returns score + explanations.
- **Request Body:**
```json
{
  "learner_id": 1,
  "answers": {
    "1": "A",
    "10": "<!DOCTYPE html>"
  }
}
```
- **cURL:**
```bash
curl -X POST http://localhost:5000/api/assessments/1/submit \
  -H "Content-Type: application/json" \
  -d '{"learner_id":1,"answers":{"1":"A","2":"C"}}'
```

---

## 6. Learner Onboarding, Progress & Results

### `POST /api/learners/identify`
Creates or retrieves a learner profile by email (temporary Task 3 pre-auth workflow) and optionally enrolls them in a course.
- **Request Body:**
```json
{
  "full_name": "Lakshna Sree",
  "email": "lakshna@example.com",
  "course_id": 1
}
```

### `POST /api/progress`
Marks a lesson completed/incomplete in `lesson_progress` and returns updated course completion metrics.
- **Request Body:**
```json
{
  "learner_id": 1,
  "lesson_id": 1,
  "is_completed": true
}
```

### `GET /api/progress/:learnerId`
Retrieves completed lesson IDs and optional `?courseId=` progress summary.

### `GET /api/learners/:learnerId/dashboard`
Returns learner stats, enrolled courses with progress, recent assessments, final exam scores, and earned certificates.

### `GET /api/results/:learnerId`
Returns all final examination and module assessment attempts for a learner.

---

## 7. Final Examinations (`/api/exams`)

> **Security Rule:** `GET /api/exams/:courseId` shuffles questions and option order while stripping `correct_option` and `explanation`.

### `GET /api/exams/:courseId`
Retrieves exam configuration and randomized questions without answers.
- **Query Params:** optional `learnerId` to include `attempts_used`.
- **cURL:** `curl "http://localhost:5000/api/exams/1?learnerId=1"`

### `POST /api/exams/:courseId/submit`
Grades submitted answers strictly server-side out of 100 marks (`passing_marks = 60`), stores the attempt in `exam_attempts`, and evaluates full certificate eligibility.
- **Request Body:**
```json
{
  "learner_id": 1,
  "question_ids": [1, 2, 3],
  "answers": {
    "1": "A",
    "2": "B"
  },
  "started_at": "2026-12-07T07:00:00.000Z"
}
```
- **Success Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Final examination evaluated successfully",
  "data": {
    "attempt_id": 1,
    "student_name": "Lakshna Sree",
    "course_name": "Web Development Fundamentals",
    "total_marks": 100,
    "marks_obtained": 82,
    "percentage": 82,
    "passing_marks": 60,
    "passed": true,
    "status": "PASS",
    "correct_answers": 41,
    "incorrect_answers": 9,
    "certificate_eligible": true
  }
}
```

---

## 8. Certificates (`/api/certificates`)

### `GET /api/certificates/eligibility?learnerId=1&courseId=1`
Checks mandatory lessons, mandatory module assessments, and final exam >= 60/100.

### `POST /api/certificates/generate`
Authorizes and persists a unique certificate (`VID-YYYY-XXXXXXXX`) only when all eligibility checks pass.
- **Request Body:**
```json
{
  "learner_id": 1,
  "course_id": 1
}
```
- **Error Response (`403 Forbidden`):** `CERTIFICATE_NOT_ELIGIBLE` if lessons, quizzes, or 60-mark exam threshold are unmet.

### `GET /api/certificates/verify/:certificateId`
Public verification endpoint returning validity, student name, course title, final score/100, and issue date (without exposing private learner email).
- **cURL:** `curl http://localhost:5000/api/certificates/verify/VID-2026-A1B2C3D4`

### `GET /api/certificates/:certificateId/download`
Streams a Landscape A4 PDF certificate rendered server-side via PDFKit + QRCode.

---

## 9. Supporting Endpoints

- `GET /api/categories` — List categories with published course counts
- `POST /api/categories` — Add a new category
- `GET /api/feedback` — List course feedback & labelled sample testimonials
- `POST /api/feedback` — Submit learner course feedback
- `POST /api/contact` — Submit support inquiry to PostgreSQL
- `GET /api/admin/overview` — Protected Admin enrollments/scores overview (`requireAuth` + `requireAdmin`)

---

## 10. Authentication & Profile Endpoints (`/api/auth` — Task 4)

All protected endpoints require `Authorization: Bearer <supabase_access_token>` verified server-side against Supabase Auth.

- `GET /api/auth/config` — Public endpoint returning only `{ configured, supabaseUrl, supabaseAnonKey }` (never exposes `SUPABASE_SERVICE_ROLE_KEY`).
- `POST /api/auth/verify-session` — Verifies a Bearer token or `{ access_token }` with Supabase Auth and returns the verified student identity.
- `GET /api/auth/me` *(Protected)* — Returns the authenticated learner profile derived from the verified token.
- `GET /api/auth/profile` *(Protected)* — Returns profile details, enrollment/completion/progress statistics, and earned certificates.
- `PUT /api/auth/profile` *(Protected)* — Updates permitted profile fields (`full_name`, `bio`, `avatar_url`). Rejects `role`, `id`, or `auth_user_id` tampering with `403 FORBIDDEN_FIELD_UPDATE`.
- `POST /api/auth/enroll` *(Protected)* — Enrolls the verified student (`req.user.id`) into `course_id` without duplicates.

See [`docs/AUTH.md`](AUTH.md) and [`docs/SECURITY.md`](SECURITY.md) for full details.
