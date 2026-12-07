-- ============================================================================
-- VIDYORA - Free Online Learning & Certification Platform
-- PostgreSQL Database Schema
-- ============================================================================

-- Clean drop order for fresh setup (optional; comment out in production)
DROP TABLE IF EXISTS contact_messages CASCADE;
DROP TABLE IF EXISTS course_feedback CASCADE;
DROP TABLE IF EXISTS certificates CASCADE;
DROP TABLE IF EXISTS exam_attempts CASCADE;
DROP TABLE IF EXISTS exam_questions CASCADE;
DROP TABLE IF EXISTS final_exams CASCADE;
DROP TABLE IF EXISTS assessment_attempts CASCADE;
DROP TABLE IF EXISTS question_options CASCADE;
DROP TABLE IF EXISTS questions CASCADE;
DROP TABLE IF EXISTS assessments CASCADE;
DROP TABLE IF EXISTS lesson_progress CASCADE;
DROP TABLE IF EXISTS enrollments CASCADE;
DROP TABLE IF EXISTS lessons CASCADE;
DROP TABLE IF EXISTS course_modules CASCADE;
DROP TABLE IF EXISTS courses CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS learners CASCADE;

-- ============================================================================
-- 1. LEARNERS (Pre-authentication Task 3 learner identification)
-- ============================================================================
CREATE TABLE learners (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_learners_email ON learners(email);

-- ============================================================================
-- 2. CATEGORIES
-- ============================================================================
CREATE TABLE categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    slug VARCHAR(120) NOT NULL UNIQUE,
    description TEXT,
    icon VARCHAR(80) DEFAULT 'book-open',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_categories_slug ON categories(slug);

-- ============================================================================
-- 3. COURSES
-- ============================================================================
CREATE TABLE courses (
    id SERIAL PRIMARY KEY,
    category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
    title VARCHAR(200) NOT NULL UNIQUE,
    slug VARCHAR(220) NOT NULL UNIQUE,
    short_description VARCHAR(320) NOT NULL,
    description TEXT NOT NULL,
    thumbnail_url VARCHAR(500) NOT NULL,
    difficulty_level VARCHAR(30) NOT NULL CHECK (difficulty_level IN ('Beginner', 'Intermediate', 'Advanced')),
    estimated_duration VARCHAR(60) NOT NULL,
    learning_objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
    prerequisites TEXT NOT NULL DEFAULT 'No prior experience required.',
    certificate_eligibility TEXT NOT NULL DEFAULT 'Complete all mandatory modules, module assessments, and score at least 60/100 in the final examination.',
    is_published BOOLEAN NOT NULL DEFAULT TRUE,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_courses_category_id ON courses(category_id);
CREATE INDEX idx_courses_published ON courses(is_published);
CREATE INDEX idx_courses_difficulty ON courses(difficulty_level);
CREATE INDEX idx_courses_slug ON courses(slug);

-- ============================================================================
-- 4. COURSE MODULES
-- ============================================================================
CREATE TABLE course_modules (
    id SERIAL PRIMARY KEY,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    module_order INTEGER NOT NULL CHECK (module_order > 0),
    is_mandatory BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (course_id, module_order)
);

CREATE INDEX idx_course_modules_course_id ON course_modules(course_id);

-- ============================================================================
-- 5. LESSONS
-- ============================================================================
CREATE TABLE lessons (
    id SERIAL PRIMARY KEY,
    module_id INTEGER NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
    title VARCHAR(220) NOT NULL,
    description TEXT NOT NULL,
    content_type VARCHAR(20) NOT NULL CHECK (content_type IN ('video', 'article', 'mixed')),
    video_url VARCHAR(500),
    content_html TEXT NOT NULL,
    code_example TEXT,
    practical_exercise TEXT,
    learning_objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
    resource_url VARCHAR(500),
    resource_label VARCHAR(160),
    estimated_minutes INTEGER NOT NULL DEFAULT 15 CHECK (estimated_minutes > 0),
    lesson_order INTEGER NOT NULL CHECK (lesson_order > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (module_id, lesson_order)
);

CREATE INDEX idx_lessons_module_id ON lessons(module_id);

-- ============================================================================
-- 6. ENROLLMENTS
-- ============================================================================
CREATE TABLE enrollments (
    id SERIAL PRIMARY KEY,
    learner_id INTEGER NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    UNIQUE (learner_id, course_id)
);

CREATE INDEX idx_enrollments_learner_id ON enrollments(learner_id);
CREATE INDEX idx_enrollments_course_id ON enrollments(course_id);

-- ============================================================================
-- 7. LESSON PROGRESS
-- ============================================================================
CREATE TABLE lesson_progress (
    id SERIAL PRIMARY KEY,
    learner_id INTEGER NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
    lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    is_completed BOOLEAN NOT NULL DEFAULT TRUE,
    completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (learner_id, lesson_id)
);

CREATE INDEX idx_lesson_progress_learner_id ON lesson_progress(learner_id);
CREATE INDEX idx_lesson_progress_lesson_id ON lesson_progress(lesson_id);

-- ============================================================================
-- 8. ASSESSMENTS (Module-Wise Quizzes & Coding Challenges)
-- ============================================================================
CREATE TABLE assessments (
    id SERIAL PRIMARY KEY,
    module_id INTEGER NOT NULL UNIQUE REFERENCES course_modules(id) ON DELETE CASCADE,
    title VARCHAR(220) NOT NULL,
    description TEXT NOT NULL,
    passing_score INTEGER NOT NULL DEFAULT 60 CHECK (passing_score BETWEEN 1 AND 100),
    max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts >= 0),
    time_limit_minutes INTEGER NOT NULL DEFAULT 20 CHECK (time_limit_minutes > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_assessments_module_id ON assessments(module_id);

-- ============================================================================
-- 9. QUESTIONS (Module Assessment Questions)
-- ============================================================================
CREATE TABLE questions (
    id SERIAL PRIMARY KEY,
    assessment_id INTEGER NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
    question_type VARCHAR(30) NOT NULL CHECK (
        question_type IN (
            'conceptual',
            'output_prediction',
            'code_identification',
            'logical_reasoning',
            'coding_puzzle'
        )
    ),
    question_text TEXT NOT NULL,
    code_snippet TEXT,
    explanation TEXT NOT NULL,
    expected_code_answer TEXT,
    points INTEGER NOT NULL DEFAULT 1 CHECK (points > 0),
    question_order INTEGER NOT NULL CHECK (question_order > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_questions_assessment_id ON questions(assessment_id);

-- ============================================================================
-- 10. QUESTION OPTIONS (Options for Module Assessment Questions)
-- ============================================================================
CREATE TABLE question_options (
    id SERIAL PRIMARY KEY,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    option_label CHAR(1) NOT NULL CHECK (option_label IN ('A', 'B', 'C', 'D')),
    option_text TEXT NOT NULL,
    is_correct BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (question_id, option_label)
);

CREATE INDEX idx_question_options_question_id ON question_options(question_id);

-- ============================================================================
-- 11. ASSESSMENT ATTEMPTS
-- ============================================================================
CREATE TABLE assessment_attempts (
    id SERIAL PRIMARY KEY,
    learner_id INTEGER NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
    assessment_id INTEGER NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
    score INTEGER NOT NULL CHECK (score >= 0),
    total_questions INTEGER NOT NULL CHECK (total_questions > 0),
    correct_answers INTEGER NOT NULL CHECK (correct_answers >= 0),
    percentage NUMERIC(5, 2) NOT NULL CHECK (percentage BETWEEN 0 AND 100),
    passed BOOLEAN NOT NULL,
    submitted_answers JSONB NOT NULL,
    attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_assessment_attempts_learner ON assessment_attempts(learner_id);
CREATE INDEX idx_assessment_attempts_assessment ON assessment_attempts(assessment_id);

-- ============================================================================
-- 12. FINAL EXAMS (100 Marks Examination Configuration per Course)
-- ============================================================================
CREATE TABLE final_exams (
    id SERIAL PRIMARY KEY,
    course_id INTEGER NOT NULL UNIQUE REFERENCES courses(id) ON DELETE CASCADE,
    title VARCHAR(220) NOT NULL,
    description TEXT NOT NULL,
    total_marks INTEGER NOT NULL DEFAULT 100 CHECK (total_marks > 0),
    passing_marks INTEGER NOT NULL DEFAULT 60 CHECK (passing_marks > 0 AND passing_marks <= total_marks),
    question_count INTEGER NOT NULL DEFAULT 50 CHECK (question_count > 0),
    marks_per_question NUMERIC(5, 2) NOT NULL DEFAULT 2.00 CHECK (marks_per_question > 0),
    duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes > 0),
    max_attempts INTEGER NOT NULL DEFAULT 3 CHECK (max_attempts >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_final_exams_course_id ON final_exams(course_id);

-- ============================================================================
-- 13. EXAM QUESTIONS (Answer keys stay strictly server-side until submission)
-- ============================================================================
CREATE TABLE exam_questions (
    id SERIAL PRIMARY KEY,
    exam_id INTEGER NOT NULL REFERENCES final_exams(id) ON DELETE CASCADE,
    question_type VARCHAR(30) NOT NULL DEFAULT 'conceptual' CHECK (
        question_type IN (
            'conceptual',
            'output_prediction',
            'code_identification',
            'logical_reasoning'
        )
    ),
    question_text TEXT NOT NULL,
    code_snippet TEXT,
    options JSONB NOT NULL,
    correct_option VARCHAR(10) NOT NULL,
    explanation TEXT NOT NULL,
    marks INTEGER NOT NULL DEFAULT 2 CHECK (marks > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_exam_questions_exam_id ON exam_questions(exam_id);

-- ============================================================================
-- 14. EXAM ATTEMPTS
-- ============================================================================
CREATE TABLE exam_attempts (
    id SERIAL PRIMARY KEY,
    learner_id INTEGER NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
    exam_id INTEGER NOT NULL REFERENCES final_exams(id) ON DELETE CASCADE,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    total_marks INTEGER NOT NULL CHECK (total_marks > 0),
    marks_obtained NUMERIC(5, 2) NOT NULL CHECK (marks_obtained >= 0),
    percentage NUMERIC(5, 2) NOT NULL CHECK (percentage BETWEEN 0 AND 100),
    correct_count INTEGER NOT NULL CHECK (correct_count >= 0),
    incorrect_count INTEGER NOT NULL CHECK (incorrect_count >= 0),
    unanswered_count INTEGER NOT NULL DEFAULT 0 CHECK (unanswered_count >= 0),
    passed BOOLEAN NOT NULL,
    submitted_answers JSONB NOT NULL,
    attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
    started_at TIMESTAMPTZ,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_exam_attempts_learner_course ON exam_attempts(learner_id, course_id);
CREATE INDEX idx_exam_attempts_exam_id ON exam_attempts(exam_id);

-- ============================================================================
-- 15. CERTIFICATES
-- ============================================================================
CREATE TABLE certificates (
    id SERIAL PRIMARY KEY,
    certificate_id VARCHAR(64) NOT NULL UNIQUE,
    learner_id INTEGER NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    exam_attempt_id INTEGER REFERENCES exam_attempts(id) ON DELETE SET NULL,
    learner_name VARCHAR(150) NOT NULL,
    course_title VARCHAR(200) NOT NULL,
    final_score INTEGER NOT NULL CHECK (final_score >= 60 AND final_score <= 100),
    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    verification_url TEXT NOT NULL,
    is_valid BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (learner_id, course_id)
);

CREATE INDEX idx_certificates_cert_id ON certificates(certificate_id);
CREATE INDEX idx_certificates_learner_id ON certificates(learner_id);

-- ============================================================================
-- 16. COURSE FEEDBACK (Includes clearly flagged sample testimonials)
-- ============================================================================
CREATE TABLE course_feedback (
    id SERIAL PRIMARY KEY,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    learner_id INTEGER REFERENCES learners(id) ON DELETE SET NULL,
    reviewer_name VARCHAR(120) NOT NULL,
    reviewer_role VARCHAR(120) DEFAULT 'Learner',
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT NOT NULL,
    is_sample BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_course_feedback_course_id ON course_feedback(course_id);

-- ============================================================================
-- 17. CONTACT MESSAGES (Support & Inquiry Submissions)
-- ============================================================================
CREATE TABLE contact_messages (
    id SERIAL PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(255) NOT NULL,
    subject VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
