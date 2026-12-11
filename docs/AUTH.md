# Vidyora Authentication Architecture & Implementation Guide

This document details the **YR Novatech Internship — Task 4** authentication system implemented for **Vidyora** using **Supabase Authentication**, **PostgreSQL**, **Node.js/Express**, and **Vanilla JavaScript**.

---

## 1. Authentication Architecture Overview

Vidyora uses a **Supabase Auth + Express Server-Side Verification** architecture:

1. **Identity & Credential Lifecycle (Supabase Auth):**
   - Registration, password hashing (bcrypt/Argon2 managed by Supabase), email verification, password recovery, session persistence, and refresh token rotation are handled directly by Supabase Auth via the official `@supabase/supabase-js` v2 client in the browser.
   - Express **does not** re-implement a custom password hashing or login database table because delegating credential storage to Supabase Auth eliminates plaintext/custom password handling risks and gives battle-tested token rotation and email workflows out of the box.
2. **Authorization & Business Logic (Node.js + Express + PostgreSQL):**
   - Every protected request from the frontend attaches `Authorization: Bearer <access_token>`.
   - Express middleware (`backend/middleware/authMiddleware.js`) verifies the token directly with Supabase Auth (`supabase.auth.getUser(token)`) using `SUPABASE_SERVICE_ROLE_KEY` (server-only).
   - Once verified, Express maps `auth_user_id` to the PostgreSQL `public.learners` record and derives `req.user.id` and `req.user.role` strictly from the database—**never** trusting user IDs, emails, or roles sent in request bodies.

---

## 2. User Flows

### Registration Flow (`frontend/register.html`, `frontend/js/register.js`)
1. Student enters Full Name (3–80 chars, trimmed), Email, Strong Password (8+ chars, uppercase, lowercase, number, special char), Confirm Password, and accepts Terms & Privacy.
2. Frontend validates all fields and displays a real-time password strength meter.
3. Calls `supabase.auth.signUp({ email, password, options: { emailRedirectTo, data: { full_name } } })`.
4. Supabase creates the `auth.users` record and triggers `public.handle_new_auth_user()` in PostgreSQL to create the corresponding `public.learners` row with `role = 'student'`.
5. If email confirmation is enabled, the student is prompted to verify their email before signing in. Duplicate email registrations are handled cleanly.

### Email Verification Flow
1. Supabase sends a verification link pointing to `<origin>/login.html?verified=1`.
2. When clicked, Supabase marks `email_confirmed_at` on `auth.users`, and the `on_auth_user_updated` PostgreSQL trigger updates `learners.email_verified = TRUE`.
3. `login.html?verified=1` displays a confirmation banner so the student can sign in. Unverified users attempting to log in are shown a friendly prompt with a **Resend Verification Email** button.

### Login Flow (`frontend/login.html`, `frontend/js/login.js`)
1. Student enters Email, Password, and optionally checks **Remember me** (`localStorage` vs `sessionStorage` session adapter).
2. Calls `supabase.auth.signInWithPassword({ email, password })`.
3. Invalid credentials return a generic message (`Invalid email or password...`) to prevent account enumeration.
4. On success, `VidyoraAuth` verifies the profile via `GET /api/auth/me`, updates the navbar to show the student's name and profile menu, and redirects to the originally requested `?redirect=` URL (validated same-origin) or `dashboard.html`.

### Logout Flow
1. Student clicks **Logout** in the navbar dropdown, mobile menu, dashboard, or profile page and confirms.
2. Calls `supabase.auth.signOut()`, clears client-side session/display cache, updates the navbar to the Guest state, and redirects to `index.html`.

### Password Reset Flow (`forgot-password.html` & `reset-password.html`)
1. On `forgot-password.html`, the user submits their email. `supabase.auth.resetPasswordForEmail(email, { redirectTo: '<origin>/reset-password.html' })` sends the recovery link. A generic confirmation message is always shown to prevent account enumeration.
2. Opening the recovery link loads `reset-password.html`, validates any recovery code/session (`exchangeCodeForSession` / `getSession` / `PASSWORD_RECOVERY` event), and handles expired or invalid links cleanly.
3. After validating strong password + confirmation, `supabase.auth.updateUser({ password })` updates the password in Supabase Auth, signs out the recovery session, and redirects to `login.html`.

---

## 3. Session Management & Token Verification

- `frontend/js/supabase-client.js` enables `persistSession: true`, `autoRefreshToken: true`, and `detectSessionInUrl: true`.
- `frontend/js/auth.js` subscribes to `supabase.auth.onAuthStateChange` (`INITIAL_SESSION`, `SIGNED_IN`, `TOKEN_REFRESHED`, `USER_UPDATED`, `SIGNED_OUT`) and keeps `GET /api/auth/me` synchronized.
- Expired or revoked tokens returned with HTTP `401` trigger session cleanup.
- No passwords or custom JWTs are ever stored in `localStorage`.

---

## 4. Protected Routes & Course Enrollment Integration

### Frontend Route Guards (`frontend/js/auth-guard.js`)
- **Public Pages:** `index.html`, `courses.html`, `course-details.html`, `about.html`, `contact.html`, `verify-certificate.html`, `privacy.html`, `terms.html`, `login.html`, `register.html`, `forgot-password.html`, `reset-password.html`.
- **Protected Student Pages:** `dashboard.html`, `learning.html`, `assessment.html`, `final-exam.html`, `certificate.html`, `profile.html`.
- **Protected Admin Page:** `admin.html` (`data-requires-auth="true"` and `data-require-role="admin"`).
- When a guest clicks **Enrol Now — Start Free**, a lesson link, or **Final Exam** on `course-details.html`, they are redirected to `login.html?redirect=<intended-url>` and automatically returned after login.

### Backend Protected Endpoints
- **Auth API (`backend/routes/authRoutes.js`):**
  - `GET /api/auth/config` — Public Supabase URL & anon key only.
  - `POST /api/auth/verify-session` — Verifies token against Supabase Auth.
  - `GET /api/auth/me` — Protected; returns verified `req.user`.
  - `GET /api/auth/profile` — Protected; returns profile, stats, and certificates.
  - `PUT /api/auth/profile` — Protected; updates `full_name`, `bio`, `avatar_url` only (rejects `role`/`id`/`auth_user_id` tampering with `403`).
  - `POST /api/auth/enroll` — Protected; enrolls `req.user.id` in `course_id` without duplicates.
- **Learning & Certificate APIs:**
  - `GET /api/lessons/:id`, `GET /api/modules/:moduleId/lessons`, `GET /api/modules/:moduleId/assessment`, `GET /api/assessments/:id`, `POST /api/assessments/:id/submit`, `GET /api/exams/:courseId`, `POST /api/exams/:courseId/submit`, `POST /api/progress`, `GET /api/progress/:learnerId`, `GET /api/learners/:learnerId/dashboard`, `GET /api/results/:learnerId`, `GET /api/certificates/eligibility`, `POST /api/certificates/generate`, `GET /api/certificates/:certificateId/download` all enforce `requireAuth` and strict ownership (`req.user.id` or `requireSelfOrAdmin`).
  - `GET /api/certificates/verify/:certificateId` remains public and omits private account details.
- **Admin APIs:**
  - `POST/PUT/DELETE` on courses, modules, lessons, assessments, exam config/questions, `POST /api/categories`, `GET /api/certificates`, and `GET /api/admin/overview` enforce `requireAuth` + `requireAdmin`.

---

## 5. Database Schema Changes & Supabase SQL Execution Instructions

Task 4 adds two independent, idempotent SQL scripts in `database/`:
- [`database/auth_schema.sql`](../database/auth_schema.sql): Creates `public.roles`, extends `public.learners` (`auth_user_id`, `role`, `avatar_url`, `bio`, `email_verified`, `last_login_at`), adds `handle_new_auth_user()` triggers on `auth.users`, adds privilege-escalation guard trigger, and enables Row Level Security (RLS) on student-owned and answer-key tables.
- [`database/auth_seed.sql`](../database/auth_seed.sql): Seeds the `student` and `admin` roles safely (`ON CONFLICT DO UPDATE`) without creating fake users or hardcoded passwords.

### Step-by-Step Supabase SQL Editor Instructions
- **Step 1:** Open Supabase Dashboard (`https://supabase.com/dashboard`).
- **Step 2:** Select the **Vidyora** project.
- **Step 3:** Open **SQL Editor** in the left sidebar.
- **Step 4:** Create a **New Query** (ensure `schema.sql` and `seed.sql` have already been executed).
- **Step 5:** Copy and execute [`database/auth_schema.sql`](../database/auth_schema.sql).
- **Step 6:** Create another **New Query**.
- **Step 7:** Copy and execute [`database/auth_seed.sql`](../database/auth_seed.sql).
- **Step 8:** Verify in **Table Editor / Database -> Triggers / Policies** that `public.roles`, the new columns on `public.learners`, trigger `on_auth_user_created`, and RLS policies were created.
- **Step 9:** Configure Supabase Authentication settings (see Section 6 below).
- **Step 10:** Test registration, email verification, login, password reset, and course enrollment.

---

## 6. Supabase Authentication Dashboard Configuration

In your Supabase project under **Authentication -> URL Configuration**:
1. **Site URL:** Set to your production Vercel frontend URL (e.g., `https://vidyora.vercel.app`) — or `http://localhost:5500` during local-only testing.
2. **Redirect URLs (Add all applicable):**
   - `http://localhost:5500/**` (local development)
   - `http://127.0.0.1:5500/**` (local development)
   - `https://<your-vercel-domain>.vercel.app/**` (Vercel production)
   - `https://<your-vercel-domain>.vercel.app/login.html`
   - `https://<your-vercel-domain>.vercel.app/reset-password.html`
3. **Email Confirmation (Authentication -> Providers -> Email):**
   - Enable **Confirm email** for production email verification.

---

## 7. Local Testing & Production Deployment

- **Backend (`backend/.env`):** Set `PORT`, `DATABASE_URL`, `DB_SSL`, `CLIENT_URL`, `PUBLIC_APP_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- **Start Backend:** `cd backend && npm install && npm start` (or `npm run dev`).
- **Start Frontend:** `npx serve frontend -l 5500`.
- **Production:** Deploy `backend/` on Render (`npm install` / `npm start`) with all environment variables above, and deploy `frontend/` on Vercel with `frontend/vercel.json` rewriting `/api/*` to your Render backend URL.
