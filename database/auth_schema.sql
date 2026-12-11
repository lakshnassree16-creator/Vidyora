-- ============================================================================
-- VIDYORA - Task 4 Authentication, Roles, Profile Sync & Row Level Security
-- Execute this script in the Supabase SQL Editor AFTER schema.sql and seed.sql.
-- Safe to run multiple times (idempotent).
-- ============================================================================

-- 1. ROLE REFERENCE TABLE
CREATE TABLE IF NOT EXISTS public.roles (
    id SERIAL PRIMARY KEY,
    name VARCHAR(20) NOT NULL UNIQUE CHECK (name IN ('student', 'admin')),
    description TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. EXTEND EXISTING LEARNERS TABLE FOR SUPABASE AUTH INTEGRATION
-- Preserves all existing Task 3 learners, enrollments, progress, attempts, and certificates.
ALTER TABLE public.learners
    ADD COLUMN IF NOT EXISTS auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'student',
    ADD COLUMN IF NOT EXISTS avatar_url TEXT,
    ADD COLUMN IF NOT EXISTS bio TEXT,
    ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'learners_role_check'
          AND conrelid = 'public.learners'::regclass
    ) THEN
        ALTER TABLE public.learners
            ADD CONSTRAINT learners_role_check CHECK (role IN ('student', 'admin'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_learners_auth_user_id ON public.learners(auth_user_id);
CREATE INDEX IF NOT EXISTS idx_learners_role ON public.learners(role);

-- 3. AUTOMATIC UPDATED_AT TIMESTAMP TRIGGER FOR LEARNERS
CREATE OR REPLACE FUNCTION public.set_learners_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_learners_updated_at ON public.learners;
CREATE TRIGGER trg_learners_updated_at
    BEFORE UPDATE ON public.learners
    FOR EACH ROW
    EXECUTE FUNCTION public.set_learners_updated_at();

-- 4. SECURE PROFILE SYNCHRONIZATION TRIGGER ON auth.users
-- Automatically creates or links a student profile when a user registers in Supabase Auth.
-- SECURITY: Always assigns role = 'student'. Never reads role from user-supplied metadata.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email TEXT;
    v_full_name TEXT;
    v_verified BOOLEAN;
BEGIN
    v_email := LOWER(TRIM(COALESCE(NEW.email, '')));
    IF v_email = '' THEN
        RETURN NEW;
    END IF;

    v_full_name := TRIM(COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''));
    IF CHAR_LENGTH(v_full_name) < 3 THEN
        v_full_name := SPLIT_PART(v_email, '@', 1);
    END IF;
    v_full_name := LEFT(v_full_name, 150);

    v_verified := (NEW.email_confirmed_at IS NOT NULL);

    -- Link existing learner by auth_user_id first, otherwise by email, otherwise insert new student
    IF EXISTS (SELECT 1 FROM public.learners WHERE auth_user_id = NEW.id) THEN
        UPDATE public.learners
        SET email = v_email,
            full_name = CASE WHEN CHAR_LENGTH(v_full_name) >= 3 THEN v_full_name ELSE full_name END,
            email_verified = v_verified,
            updated_at = NOW()
        WHERE auth_user_id = NEW.id;
    ELSE
        INSERT INTO public.learners (auth_user_id, full_name, email, role, email_verified)
        VALUES (NEW.id, v_full_name, v_email, 'student', v_verified)
        ON CONFLICT (email) DO UPDATE
        SET auth_user_id = COALESCE(public.learners.auth_user_id, EXCLUDED.auth_user_id),
            full_name = CASE
                WHEN CHAR_LENGTH(TRIM(COALESCE(public.learners.full_name, ''))) < 3 THEN EXCLUDED.full_name
                ELSE public.learners.full_name
            END,
            email_verified = EXCLUDED.email_verified,
            updated_at = NOW();
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_auth_user();

DROP TRIGGER IF EXISTS on_auth_user_updated ON auth.users;
CREATE TRIGGER on_auth_user_updated
    AFTER UPDATE OF email, email_confirmed_at, raw_user_meta_data ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_auth_user();

-- 5. PRIVILEGE ESCALATION GUARD TRIGGER FOR DIRECT POSTGREST/RLS UPDATES
-- Prevents authenticated students from altering their own role, id, or auth_user_id.
CREATE OR REPLACE FUNCTION public.prevent_learner_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF auth.uid() IS NOT NULL THEN
        IF NEW.role IS DISTINCT FROM OLD.role THEN
            RAISE EXCEPTION 'Students cannot modify their own role.';
        END IF;
        IF NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id THEN
            RAISE EXCEPTION 'auth_user_id cannot be modified.';
        END IF;
        IF NEW.id IS DISTINCT FROM OLD.id THEN
            RAISE EXCEPTION 'Learner ID cannot be modified.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_learner_privilege_escalation ON public.learners;
CREATE TRIGGER trg_prevent_learner_privilege_escalation
    BEFORE UPDATE ON public.learners
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_learner_privilege_escalation();

-- 6. HELPER FUNCTION FOR RLS OWNERSHIP CHECKS
CREATE OR REPLACE FUNCTION public.current_learner_id()
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT id FROM public.learners WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

-- 7. ROW LEVEL SECURITY (RLS) POLICIES FOR STUDENT-OWNED RECORDS
-- Note: The Express backend connects via privileged PostgreSQL credentials (bypassing RLS)
-- and enforces JWT + role authorization in middleware. RLS provides defense-in-depth
-- if Supabase PostgREST / Data API is accessed directly with the anon/authenticated key.

ALTER TABLE public.learners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;

-- Protect sensitive server-only answer-key tables from direct anon/authenticated PostgREST reads
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_questions ENABLE ROW LEVEL SECURITY;

-- Learners policies
DROP POLICY IF EXISTS "learners_select_own" ON public.learners;
CREATE POLICY "learners_select_own"
    ON public.learners FOR SELECT
    TO authenticated
    USING (auth_user_id = auth.uid());

DROP POLICY IF EXISTS "learners_update_own" ON public.learners;
CREATE POLICY "learners_update_own"
    ON public.learners FOR UPDATE
    TO authenticated
    USING (auth_user_id = auth.uid())
    WITH CHECK (auth_user_id = auth.uid());

-- Enrollments policies
DROP POLICY IF EXISTS "enrollments_select_own" ON public.enrollments;
CREATE POLICY "enrollments_select_own"
    ON public.enrollments FOR SELECT
    TO authenticated
    USING (learner_id = public.current_learner_id());

DROP POLICY IF EXISTS "enrollments_insert_own" ON public.enrollments;
CREATE POLICY "enrollments_insert_own"
    ON public.enrollments FOR INSERT
    TO authenticated
    WITH CHECK (learner_id = public.current_learner_id());

-- Lesson progress policies
DROP POLICY IF EXISTS "lesson_progress_select_own" ON public.lesson_progress;
CREATE POLICY "lesson_progress_select_own"
    ON public.lesson_progress FOR SELECT
    TO authenticated
    USING (learner_id = public.current_learner_id());

DROP POLICY IF EXISTS "lesson_progress_insert_own" ON public.lesson_progress;
CREATE POLICY "lesson_progress_insert_own"
    ON public.lesson_progress FOR INSERT
    TO authenticated
    WITH CHECK (learner_id = public.current_learner_id());

DROP POLICY IF EXISTS "lesson_progress_update_own" ON public.lesson_progress;
CREATE POLICY "lesson_progress_update_own"
    ON public.lesson_progress FOR UPDATE
    TO authenticated
    USING (learner_id = public.current_learner_id())
    WITH CHECK (learner_id = public.current_learner_id());

-- Assessment attempts policies (read-only for students; server inserts graded attempts)
DROP POLICY IF EXISTS "assessment_attempts_select_own" ON public.assessment_attempts;
CREATE POLICY "assessment_attempts_select_own"
    ON public.assessment_attempts FOR SELECT
    TO authenticated
    USING (learner_id = public.current_learner_id());

-- Exam attempts policies (read-only for students; server inserts graded attempts)
DROP POLICY IF EXISTS "exam_attempts_select_own" ON public.exam_attempts;
CREATE POLICY "exam_attempts_select_own"
    ON public.exam_attempts FOR SELECT
    TO authenticated
    USING (learner_id = public.current_learner_id());

-- Certificates policies (read-only for owning student; public verification uses Express endpoint)
DROP POLICY IF EXISTS "certificates_select_own" ON public.certificates;
CREATE POLICY "certificates_select_own"
    ON public.certificates FOR SELECT
    TO authenticated
    USING (learner_id = public.current_learner_id());
