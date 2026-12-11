# Vidyora Security Architecture & Hardening Measures

This document describes the security controls implemented across the Vidyora frontend, Express REST API, Supabase Authentication integration, and PostgreSQL database for **Task 4**.

---

## 1. Password Security
- **Zero Custom Password Storage:** Passwords are never stored, logged, or hashed in custom Express controllers or PostgreSQL `learners` columns.
- **Supabase Auth Credential Handling:** All password hashing, salting, and comparison occur exclusively inside Supabase Auth (`auth.users`).
- **Strong Password Policy:** Frontend registration and password-reset forms enforce a minimum of 8 characters including uppercase, lowercase, numeric, and special characters alongside a live strength meter.

## 2. Server-Side Token Verification
- Every protected Express endpoint uses `requireAuth` (`backend/middleware/authMiddleware.js`).
- Tokens are extracted from the `Authorization: Bearer <token>` header and verified server-side via `supabase.auth.getUser(token)` (`backend/services/authService.js`).
- Expired (`TOKEN_EXPIRED`), malformed, or revoked (`INVALID_TOKEN`) tokens are rejected with HTTP `401`.
- Access tokens and passwords are never written to server logs or client `localStorage` custom wrappers.

## 3. Session Management
- Managed via official Supabase JS SDK (`persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: true`).
- Supports refresh token rotation configured in Supabase Auth.
- "Remember me" chooses between `localStorage` and `sessionStorage` via the Supabase client storage adapter—never storing raw passwords or fake session cookies.
- Logout invokes `supabase.auth.signOut()`, clears client display cache, and invalidates access to protected UI and APIs.

## 4. Role-Based Access Control (RBAC) & Privilege Escalation Prevention
- Supported roles: `student` (default) and `admin`.
- The PostgreSQL trigger `handle_new_auth_user()` always inserts `role = 'student'`, ignoring any role field inside user metadata.
- `PUT /api/auth/profile` explicitly rejects (`403 FORBIDDEN_FIELD_UPDATE`) any request attempting to pass `role`, `id`, or `auth_user_id`.
- A database-level `BEFORE UPDATE` trigger (`prevent_learner_privilege_escalation`) blocks authenticated PostgREST users from altering `role`, `id`, or `auth_user_id`.
- All admin endpoints (`POST/PUT/DELETE` courses, modules, lessons, assessments, exam config/questions, categories, admin overview) require `requireAuth` + `requireAdmin`.

## 5. Row Level Security (RLS)
- Enabled in [`database/auth_schema.sql`](../database/auth_schema.sql) on `learners`, `enrollments`, `lesson_progress`, `assessment_attempts`, `exam_attempts`, and `certificates`.
- Students can read/update only their own permitted records (`auth_user_id = auth.uid()` / `learner_id = public.current_learner_id()`).
- Students **cannot** insert, update, or delete `assessment_attempts`, `exam_attempts`, or `certificates` directly.
- Answer-key tables (`questions`, `question_options`, `exam_questions`) have RLS enabled with no `anon`/`authenticated` policies, blocking direct Supabase Data API reads of correct answers.

## 6. Environment Variable & Secret Protection
- `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL` reside strictly in server-side environment variables (`backend/.env` locally, Render Dashboard in production) and are excluded from Git via `.gitignore`.
- `GET /api/auth/config` exposes only public `SUPABASE_URL` and `SUPABASE_ANON_KEY`.

## 7. CORS, Helmet & Rate Limiting
- **Helmet** sets secure HTTP response headers.
- **CORS** restricts cross-origin API calls to configured `CLIENT_URL` origins and local dev ports (`localhost` / `127.0.0.1`).
- **Rate Limiting (`express-rate-limit`):** General `/api` limiter (300 req / 15 min) and stricter `sensitiveEndpointLimiter` (45 req / 15 min) on assessment submissions, exam submissions, certificate generation, contact form, and `/api/auth/verify-session`.

## 8. Input Validation, XSS & SQL Injection Prevention
- **Parameterized Queries:** Every PostgreSQL query uses positional `$1, $2, ...` parameters via `pg`—zero string-interpolated user values.
- **XSS Sanitization:** Lesson HTML (`sanitize-html`), profile fields (`cleanPlainText`), and frontend DOM rendering (`VidyoraUI.escapeHtml`) sanitize user-controlled content.
- **Validation:** Positive integer param checks (`validateIntParam`), request body validators, and strict URL protocol checks (`http:` / `https:`) prevent malformed inputs.

## 9. Account Enumeration & Open Redirect Prevention
- Login returns generic error messages (`Invalid email or password...`) without disclosing whether an email exists.
- Password recovery (`forgot-password.html`) always displays a generic confirmation message regardless of whether the email is registered.
- Login `?redirect=` handling verifies `target.origin === window.location.origin` before redirecting, preventing open-redirect phishing.

## 10. Public Verification Privacy
- `GET /api/certificates/verify/:certificateId` exposes only public credential verification metadata (`certificate_id`, `student_name`, `course_title`, `final_score`, `issued_at`, `is_valid`) and never exposes student email addresses or account IDs.
- Personal PDF downloads (`GET /api/certificates/:certificateId/download`) require authentication and verify certificate ownership (`certificate.learner_id === req.user.id || req.user.role === 'admin'`).
