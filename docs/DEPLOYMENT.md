# Vidyora Deployment Guide (PostgreSQL + Render + Vercel)

This guide covers deploying **Vidyora** cleanly from GitHub to production.

---

## Step 1: Push Repository to GitHub

Ensure `.env` files are ignored (handled by root `.gitignore`) and commit `frontend/`, `backend/`, `database/`, `docs/`, and `README.md`.

```bash
git init
git add .
git commit -m "Initial Vidyora full-stack platform (Task 3)"
git branch -M main
git remote add origin https://github.com/<your-username>/vidyora.git
git push -u origin main
```

---

## Step 2: Provision & Seed PostgreSQL Database

1. Create a managed PostgreSQL database on **Render PostgreSQL**, **Neon**, or **Supabase**.
2. Copy the **External Database Connection String** (`DATABASE_URL`), e.g.:
   `postgresql://user:password@host:5432/vidyora_db?sslmode=require`
3. Execute schema and seed scripts against the production database (local DB data does NOT carry over automatically):

```bash
psql "postgresql://user:password@host:5432/vidyora_db?sslmode=require" -f database/schema.sql
psql "postgresql://user:password@host:5432/vidyora_db?sslmode=require" -f database/seed.sql
psql "postgresql://user:password@host:5432/vidyora_db?sslmode=require" -f database/auth_schema.sql
psql "postgresql://user:password@host:5432/vidyora_db?sslmode=require" -f database/auth_seed.sql
```
*(Or paste `auth_schema.sql` and `auth_seed.sql` directly into the Supabase SQL Editor after `schema.sql` and `seed.sql`.)*

4. Verify row counts:

```bash
psql "$DATABASE_URL" -c "SELECT COUNT(*) AS courses FROM courses; SELECT COUNT(*) AS modules FROM course_modules; SELECT COUNT(*) AS exam_questions FROM exam_questions;"
```

---

## Step 3: Deploy Backend on Render (Node.js Web Service)

1. In Render Dashboard, click **New + -> Web Service** and connect your GitHub repository.
2. Configure Service Settings:
   - **Root Directory:** `backend`
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
3. Add Environment Variables in Render:
   - `PORT=5000`
   - `NODE_ENV=production`
   - `DATABASE_URL=<your_production_postgresql_url>`
   - `DB_SSL=true`
   - `CLIENT_URL=https://<your-vercel-project>.vercel.app`
   - `PUBLIC_APP_URL=https://<your-vercel-project>.vercel.app`
   - `SUPABASE_URL=<your_supabase_project_url>`
   - `SUPABASE_ANON_KEY=<your_supabase_publishable_or_anon_key>`
   - `SUPABASE_SERVICE_ROLE_KEY=<your_server_only_service_role_key>`
4. Deploy and confirm `https://<your-render-service>.onrender.com/api/health` returns `200 OK` with `"database": "CONNECTED"`.

---

## Step 3B: Configure Supabase Auth URLs

In **Supabase Dashboard -> Authentication -> URL Configuration**:
- **Site URL:** `https://<your-vercel-project>.vercel.app`
- **Redirect URLs:** Add:
  - `http://localhost:5500/**`
  - `https://<your-vercel-project>.vercel.app/**`
  - `https://<your-vercel-project>.vercel.app/login.html`
  - `https://<your-vercel-project>.vercel.app/reset-password.html`

---

## Step 4: Deploy Frontend on Vercel

1. Ensure `frontend/vercel.json` rewrite destination points to your live Render backend URL (currently `https://vidyora-j19s.onrender.com`):
   ```json
   {
     "source": "/api/(.*)",
     "destination": "https://vidyora-j19s.onrender.com/api/$1"
   }
   ```
   *(Because `frontend/js/config.js` falls back to `/api` in production, proxying `/api/*` through `vercel.json` avoids hardcoding backend URLs across HTML files and keeps API requests same-origin! Alternatively, you can add `<meta name="vidyora-api-base" content="https://<your-render-service>.onrender.com/api">` and rely on Render CORS.)*
2. In Vercel Dashboard, click **Add New -> Project** and import your GitHub repo.
3. Configure Project Settings:
   - **Framework Preset:** `Other`
   - **Root Directory:** `frontend`
   - **Build Command:** *(leave empty — pure static HTML/CSS/JS)*
   - **Output Directory:** `.`
4. Deploy and verify:
   - Direct page navigation works (`/courses.html`, `/course-details.html?id=1`, `/verify-certificate.html`)
   - Courses load from PostgreSQL via `/api/courses`
   - Certificate PDF downloads and QR verification links resolve to your Vercel domain.
