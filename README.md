<p align="center">
  <img src="frontend/assets/images/logo.svg" alt="Vidyora Logo" width="88" />
</p>

<h1 align="center">Vidyora — Free Online Learning &amp; Certification Platform</h1>

<p align="center">
  <strong>Learn without limits. Grow with knowledge.</strong>
</p>

<p align="center">
  Full-stack e-learning platform built with HTML, CSS, Vanilla JavaScript, Node.js, Express, PostgreSQL, and PDFKit.
  <br />
  Developed as part of the <strong>YR Novatech Full Stack Development Internship — Task 3</strong>.
</p>

---

## 1. Project Description

**Vidyora** is a free, accessible online learning and certification platform where learners can browse structured technical courses, study module-by-module through YouTube video embeds and rich written lessons, practice with module quizzes and coding puzzles, take a timed 100-mark final examination, and earn downloadable Landscape A4 PDF certificates displaying their actual final score and a QR verification code.

> **Task 3 Scope Notice:** Per internship task guidelines, full user authentication (signup, login, password hashing, JWT/session middleware, and production role-based access control) is intentionally excluded from Task 3 and reserved for Task 4. A temporary pre-authentication learner onboarding flow (`POST /api/learners/identify`) and a clearly labelled local/demo Admin Course Management page (`frontend/admin.html`) are provided for Task 3 testing.

---

## 2. Objectives

- Deliver a complete, responsive, zero-paywall e-learning experience across desktop, tablet, and mobile devices.
- Architect a clean MVC RESTful API in Node.js and Express backed by a normalized PostgreSQL relational database.
- Implement at least four full database-integrated CRUD resources (`Courses`, `Modules`, `Lessons`, and `Assessments`) with validation, pagination, filtering, and centralized error handling.
- Enforce server-side evaluation for all module quizzes, coding challenges, and 100-mark final exams without exposing answer keys to clients.
- Issue tamper-resistant, score-based PDF certificates (`>= 60/100`) with public QR verification.

---

## 3. Key Features

- **7 Complete Free Technical Courses** (each with 8 structured modules, 16 lessons, 8 module assessments of 10 questions each, and a 50-question × 2-mark = 100-mark final exam):
  1. Web Development Fundamentals
  2. Java Programming
  3. Python Programming
  4. JavaScript Fundamentals
  5. SQL and PostgreSQL
  6. UI/UX Design with Figma
  7. Introduction to Artificial Intelligence
- **Interactive Classroom (`learning.html`):** Collapsible module/lesson sidebar, responsive YouTube embeds with fallback links, server-sanitized HTML lesson content, copyable code examples, hands-on exercises, and PostgreSQL-persisted progress tracking.
- **Module-Wise Assessments (`assessment.html`):** Conceptual MCQs, output prediction, code identification, logical reasoning, and safe server-validated coding puzzles (no `eval()`).
- **100-Mark Final Examination (`final-exam.html`):** Timed exam interface with randomized question & option order, question navigator palette, mark-for-review, submission confirmation, and strict 60/100 passing threshold.
- **Score-Based PDF Certificates & Public QR Verification (`certificate.html`, `verify-certificate.html`):** Server-authorized PDFKit generation with Vidyora branding, exact score (`SCORE/100`), unique ID (`VID-YYYY-XXXXXXXX`), and QR verification.
- **Student Dashboard (`dashboard.html`) & Demo Admin Portal (`admin.html`):** Track enrollments, progress, quiz/exam scores, and manage course content.
- **Modern Accessible UI:** Outfit + Inter typography, Vidyora Navy/Indigo/Teal design tokens, light/dark theme toggle, loading skeletons, empty/error states, and toast notifications.

---

## 4. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Semantic HTML5, CSS3 (Custom Properties, Grid, Flexbox), Vanilla JavaScript (ES6+) |
| **Backend** | Node.js (>=18), Express.js, Helmet, CORS, Morgan, Express Rate Limit, `sanitize-html` |
| **Database** | PostgreSQL (`pg` connection pooling, parameterized SQL, ACID transactions) |
| **Certificates** | PDFKit (Landscape A4 rendering), `qrcode` |
| **Deployment** | Vercel (Frontend), Render (Backend Web Service), Managed PostgreSQL (Render/Neon/Supabase) |

---

## 5. Project Folder Structure

```text
Vidyora/
├── frontend/
│   ├── index.html, courses.html, course-details.html, learning.html,
│   │   assessment.html, final-exam.html, certificate.html,
│   │   verify-certificate.html, dashboard.html, about.html, contact.html,
│   │   admin.html, privacy.html, terms.html, vercel.json
│   ├── css/
│   │   ├── style.css, responsive.css, dashboard.css, learning.css, certificate.css
│   ├── js/
│   │   ├── config.js, api.js, main.js, courses.js, course-details.js,
│   │   ├── learning.js, assessment.js, final-exam.js, certificate.js,
│   │   ├── dashboard.js, admin.js
│   └── assets/
│       └── images/ (logo.svg, favicon.svg, hero/, courses/)
├── backend/
│   ├── config/database.js
│   ├── controllers/ (course, module, lesson, assessment, exam, certificate, learner)
│   ├── routes/ (course, module, lesson, assessment, exam, certificate)
│   ├── middleware/ (errorHandler.js, validateRequest.js, rateLimiter.js)
│   ├── services/ (scoringService.js, progressService.js, certificateService.js)
│   ├── utils/ (apiResponse.js, generateCertificateId.js)
│   ├── validators/ (courseValidator.js, assessmentValidator.js, examValidator.js)
│   ├── tests/api.test.js
│   ├── app.js, server.js, package.json, .env.example
├── database/
│   ├── schema.sql
│   ├── seed.sql
│   └── README.md
├── docs/
│   ├── API.md
│   ├── DATABASE.md
│   ├── CERTIFICATE.md
│   └── DEPLOYMENT.md
├── .gitignore
└── README.md
```

---

## 6. Installation & Local Development Setup

### Prerequisites
- Node.js `v18+` and `npm`
- PostgreSQL `v14+` (local installation or cloud PostgreSQL URL such as Neon/Render/Supabase)

### Step 1: Clone and Install Backend Dependencies
```bash
git clone <your-repo-url>
cd vidyora/backend
npm install
```

### Step 2: Environment Configuration
Copy `backend/.env.example` to `backend/.env` and fill in your PostgreSQL connection string:
```bash
cp .env.example .env
```
Example `backend/.env`:
```env
PORT=5000
NODE_ENV=development
DATABASE_URL=postgresql://postgres:your_password@localhost:5432/vidyora_db
DB_SSL=false
CLIENT_URL=http://localhost:5500
PUBLIC_APP_URL=http://localhost:5500
```

### Step 3: Database Setup (Schema & Seed Execution)
Create the database and run `database/schema.sql` followed by `database/seed.sql`:
```bash
createdb vidyora_db
psql -d vidyora_db -f ../database/schema.sql
psql -d vidyora_db -f ../database/seed.sql
```
*(See [`database/README.md`](database/README.md) for cloud `DATABASE_URL` instructions.)*

### Step 4: Start the Backend Server
```bash
cd backend
npm run dev   # or: npm start
```
Verify health endpoint: `http://localhost:5000/api/health`

### Step 5: Start the Frontend
Serve the `frontend/` folder with any static HTTP server (e.g., VS Code Live Server on port `5500`, or `npx serve frontend -l 5500`):
```bash
npx serve frontend -l 5500
```
Open `http://localhost:5500/index.html` in your browser. `frontend/js/config.js` automatically detects `localhost` and targets `http://localhost:5000/api`.

---

## 7. REST API Overview & Documentation

All endpoints return consistent JSON responses (`{ success, message, data }`) and enforce parameterized SQL queries and input validation:

- **Courses CRUD:** `GET /api/courses`, `GET /api/courses/:id`, `POST /api/courses`, `PUT /api/courses/:id`, `DELETE /api/courses/:id`
- **Modules CRUD:** `GET /api/courses/:courseId/modules`, `GET /api/modules/:id`, `POST /api/modules`, `PUT /api/modules/:id`, `DELETE /api/modules/:id`
- **Lessons CRUD:** `GET /api/modules/:moduleId/lessons`, `GET /api/lessons/:id`, `POST /api/lessons`, `PUT /api/lessons/:id`, `DELETE /api/lessons/:id`
- **Assessments CRUD & Grading:** `GET /api/assessments/:id`, `POST /api/assessments`, `PUT /api/assessments/:id`, `DELETE /api/assessments/:id`, `POST /api/assessments/:id/submit`
- **Progress, Learners & Results:** `POST /api/learners/identify`, `GET /api/learners/:learnerId/dashboard`, `POST /api/progress`, `GET /api/progress/:learnerId`, `GET /api/results/:learnerId`
- **Final Exams:** `GET /api/exams/:courseId`, `POST /api/exams/:courseId/submit`
- **Certificates:** `POST /api/certificates/generate`, `GET /api/certificates/verify/:certificateId`, `GET /api/certificates/:certificateId/download`
- **Health & Supporting:** `GET /api/health`, `GET/POST /api/categories`, `GET/POST /api/feedback`, `POST /api/contact`

Full request/response schemas and cURL examples are documented in [`docs/API.md`](docs/API.md).

---

## 8. Database Model Overview

PostgreSQL schema (`database/schema.sql`) includes 17 tables with strict `PRIMARY KEY`, `FOREIGN KEY`, `UNIQUE`, `NOT NULL`, and `CHECK` constraints plus performance indexes:
`learners`, `categories`, `courses`, `course_modules`, `lessons`, `enrollments`, `lesson_progress`, `assessments`, `questions`, `question_options`, `assessment_attempts`, `final_exams`, `exam_questions`, `exam_attempts`, `certificates`, `course_feedback`, and `contact_messages`.

Detailed column and relationship specs are in [`docs/DATABASE.md`](docs/DATABASE.md).

---

## 9. Assessment, Final Exam & Certificate Logic

- **Module Assessments:** 10 questions per module mixing conceptual MCQs, output prediction, code identification, logical reasoning, and coding puzzles. Server-side grading validates answers against `question_options` and normalized `expected_code_answer` without unsafe `eval()`, returning immediate explanations.
- **Final Examination (100 Marks):** Configured per course (`50` questions × `2` marks = `100` marks, `60` minutes, `60/100` passing score). Questions and options are shuffled on retrieval while stripping `correct_option` and `explanation`. Server calculates exact marks obtained and persists attempts in `exam_attempts`.
- **Certificate Eligibility & PDF Generation:** Only the backend authorizes certificate issuance after verifying:
  1. All mandatory module lessons are completed in `lesson_progress`.
  2. All mandatory module assessments have been passed.
  3. Final exam score is `>= 60/100`.
  Unique IDs (`VID-YYYY-XXXXXXXX`) and Landscape A4 PDFs with QR verification codes are generated via PDFKit. See [`docs/CERTIFICATE.md`](docs/CERTIFICATE.md).

---

## 10. Deployment Instructions

- **Database:** Execute `database/schema.sql` and `database/seed.sql` against your managed PostgreSQL `DATABASE_URL`.
- **Backend (Render):** Deploy `backend/` as a Node.js Web Service (`npm install` / `npm start`) with `DATABASE_URL`, `DB_SSL=true`, `CLIENT_URL`, and `PUBLIC_APP_URL`.
- **Frontend (Vercel):** Deploy `frontend/` as a static site and point `frontend/vercel.json` `/api/*` rewrite to your Render service URL.

See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for the complete walkthrough.

---

## 11. Screenshots

*(Add screenshots of your running deployment here after deploying to Vercel & Render:)*
- Homepage & Course Catalog (`index.html`, `courses.html`)
- Interactive Classroom & YouTube/Article Lesson (`learning.html`)
- Module Assessment & 100-Mark Final Exam (`assessment.html`, `final-exam.html`)
- Student Dashboard & Downloaded PDF Certificate (`dashboard.html`, `certificate.html`)

---

## 12. Future Enhancements (Task 4 & Beyond)

- Full user authentication (JWT/sessions, bcrypt password hashing, email verification, and password reset — Task 4).
- Role-based access control protecting the Admin Course Management portal.
- Interactive sandboxed code runner containers and instructor analytics dashboards.

---

## 13. Internship Task Relevance

This project fulfills **YR Novatech Full Stack Development Internship — Task 3** requirements:
- Multi-page responsive frontend in vanilla HTML/CSS/JS
- Node.js + Express MVC REST API connected to PostgreSQL
- Four+ complete CRUD resources with parameterized SQL, validation, error handling, pagination, filtering, rate limiting, and CORS
- Complete API, database, certificate, and deployment documentation
- Full authentication intentionally scoped out for Task 4.

---

## 14. YR NOVATECH INTERNSHIP – TASK 4: USER AUTHENTICATION

### What Was Implemented
- **Supabase Authentication & Session Management:** Full student registration (`frontend/register.html`), login (`frontend/login.html`), logout, email verification (`?verified=1` + resend verification), forgot password (`frontend/forgot-password.html`), password recovery (`frontend/reset-password.html`), session persistence, refresh token rotation, and `onAuthStateChange` synchronization (`frontend/js/auth.js`, `frontend/js/supabase-client.js`).
- **Express Server-Side Token & Role Verification:** Added `backend/middleware/authMiddleware.js`, `backend/middleware/roleMiddleware.js`, `backend/services/authService.js`, `backend/controllers/authController.js`, and `backend/routes/authRoutes.js` (`/api/auth/config`, `/api/auth/me`, `/api/auth/profile`, `/api/auth/verify-session`, `/api/auth/enroll`).
- **Protected Learning Platform & Course Integration:** Guarded student dashboard, classroom, module assessments, final exams, personal certificates, and profile (`frontend/profile.html`) on both frontend (`frontend/js/auth-guard.js`) and backend APIs. Unauthenticated users clicking **Enrol Now** are redirected to `login.html?redirect=...` and returned to their course after login. Admin endpoints and `admin.html` require verified `role = 'admin'`.
- **UI & Brand Enhancements:** Updated Vidyora visual identity (`#101B38` Midnight Navy, `#4F46E5` Indigo, `#14B8A6` Teal, Outfit + Inter), split-screen auth layouts with custom SVG illustrations, password strength meter, show/hide password toggles, dynamic Guest/Authenticated navbar with profile dropdown, and reduced-motion-aware transitions.

### Technologies Used
- **Auth & Database:** Supabase Auth (`@supabase/supabase-js` v2), PostgreSQL with Row Level Security (RLS) and `auth.users` triggers
- **Backend:** Node.js, Express.js, Helmet, CORS, Express Rate Limit, `sanitize-html`
- **Frontend:** HTML5, CSS3, Vanilla JavaScript
- **Documentation:** [`docs/AUTH.md`](docs/AUTH.md), [`docs/SECURITY.md`](docs/SECURITY.md)

### Authentication Flow & Security Measures
1. Frontend authenticates directly with Supabase Auth and sends `Authorization: Bearer <access_token>` to Express.
2. Express verifies every token server-side via `supabase.auth.getUser(token)` and maps `auth_user_id` to `public.learners`—never trusting client-supplied user IDs, emails, or roles.
3. Database triggers auto-create `student` profiles on signup and block privilege escalation (`role` changes). RLS restricts student-owned tables and locks down answer-key tables (`questions`, `question_options`, `exam_questions`).
4. Generic login/recovery errors prevent account enumeration; `SUPABASE_SERVICE_ROLE_KEY` remains strictly server-side.

### SQL Files Added
- [`database/auth_schema.sql`](database/auth_schema.sql) — Extends `learners`, adds `roles`, `auth.users` sync triggers, privilege-escalation guard trigger, and RLS policies.
- [`database/auth_seed.sql`](database/auth_seed.sql) — Idempotently seeds `student` and `admin` role definitions without fake users or hardcoded passwords.

#### Supabase SQL Editor Execution Instructions
1. Open Supabase Dashboard -> select **Vidyora** -> open **SQL Editor**.
2. Create a new query, paste and execute `database/auth_schema.sql`.
3. Create another query, paste and execute `database/auth_seed.sql`.
4. Verify `roles`, `learners.auth_user_id`, trigger `on_auth_user_created`, and RLS policies exist.
5. Configure Site URL & Redirect URLs under **Authentication -> URL Configuration**.

### Deployment Configuration
- **Backend (Render):** `PORT=5000`, `NODE_ENV=production`, `DATABASE_URL`, `DB_SSL=true`, `CLIENT_URL`, `PUBLIC_APP_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- **Frontend (Vercel):** Static `frontend/` deployment with `/api/*` rewrite in `frontend/vercel.json` and Supabase redirect URLs configured in Supabase Dashboard.

### Testing Results
- Automated backend test suite (`backend/tests/api.test.js` & `backend/tests/auth.test.js`) verifies token verification, protected route enforcement (`401`/`403`), role checks, profile update tamper protection, and Task 3 regression tests. See the final test output summary for exact execution details.
