-- ============================================================================
-- VIDYORA - Task 4 Authentication Reference Seed Data
-- Execute this script in the Supabase SQL Editor AFTER database/auth_schema.sql.
-- Safe to run multiple times (idempotent).
--
-- SECURITY NOTICE:
-- - This file seeds ONLY safe role reference records.
-- - It intentionally does NOT create fake Supabase Auth users.
-- - It intentionally does NOT insert plaintext passwords or hardcoded admin accounts.
-- - Real users must register through Supabase Auth (frontend/register.html).
-- ============================================================================

INSERT INTO public.roles (name, description)
VALUES
    ('student', 'Default learner role: enroll in free courses, track progress, take assessments/exams, and earn verified certificates.'),
    ('admin', 'Platform administrator role: manage courses, modules, lessons, exam rules, and review platform activity.')
ON CONFLICT (name) DO UPDATE
SET description = EXCLUDED.description;

-- ============================================================================
-- OPTIONAL: PROMOTE AN EXISTING REGISTERED USER TO ADMIN
-- Never hardcode admin credentials in seed files. To promote an actual
-- registered & email-verified user to admin, run the statement below manually
-- in the Supabase SQL Editor with their real registered email address:
--
--   UPDATE public.learners
--   SET role = 'admin', updated_at = NOW()
--   WHERE LOWER(email) = LOWER('your-admin-email@example.com');
-- ============================================================================
