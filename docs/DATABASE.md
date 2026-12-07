# Vidyora PostgreSQL Database Documentation

The Vidyora relational schema is defined in [`database/schema.sql`](../database/schema.sql) and seeded via [`database/seed.sql`](../database/seed.sql).

## Entity-Relationship Overview

```text
categories (1) ──< (N) courses (1) ──< (N) course_modules (1) ──< (N) lessons
                         │                      │
                         │ (1:1)                │ (1:1)
                         ▼                      ▼
                    final_exams            assessments
                         │                      │
                         ▼                      ▼
                  exam_questions            questions ──< question_options

learners (1) ──< enrollments >── courses
learners (1) ──< lesson_progress >── lessons
learners (1) ──< assessment_attempts >── assessments
learners (1) ──< exam_attempts >── final_exams
learners (1) ──< certificates >── courses
```

---

## Table Reference

### 1. `learners`
Stores pre-authentication learner identity profiles (Task 3).
- **PK:** `id SERIAL`
- **Columns:** `full_name VARCHAR(150) NOT NULL`, `email VARCHAR(255) NOT NULL UNIQUE`, `created_at`, `updated_at`
- **Indexes:** `idx_learners_email`

### 2. `categories`
Organizes courses into technical tracks.
- **PK:** `id SERIAL`
- **Columns:** `name VARCHAR(100) NOT NULL UNIQUE`, `slug VARCHAR(120) NOT NULL UNIQUE`, `description TEXT`, `icon VARCHAR(80)`, `created_at`
- **Indexes:** `idx_categories_slug`

### 3. `courses`
Stores course catalog entries (all free).
- **PK:** `id SERIAL`
- **FK:** `category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT`
- **Constraints:** `title UNIQUE`, `slug UNIQUE`, `CHECK (difficulty_level IN ('Beginner', 'Intermediate', 'Advanced'))`
- **Columns:** `short_description`, `description`, `thumbnail_url`, `estimated_duration`, `learning_objectives JSONB`, `prerequisites`, `certificate_eligibility`, `is_published`, `is_featured`, timestamps
- **Indexes:** `idx_courses_category_id`, `idx_courses_published`, `idx_courses_difficulty`, `idx_courses_slug`

### 4. `course_modules`
Structured syllabus modules per course (7–8 per seeded course).
- **PK:** `id SERIAL`
- **FK:** `course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE`
- **Constraints:** `CHECK (module_order > 0)`, `UNIQUE (course_id, module_order)`

### 5. `lessons`
Supports YouTube video lessons and rich sanitized HTML materials.
- **PK:** `id SERIAL`
- **FK:** `module_id INTEGER NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE`
- **Constraints:** `CHECK (content_type IN ('video', 'article', 'mixed'))`, `CHECK (estimated_minutes > 0)`, `UNIQUE (module_id, lesson_order)`

### 6. `enrollments`
Tracks learner course enrollments and completion state.
- **PK:** `id SERIAL`
- **FKs:** `learner_id -> learners(id) ON DELETE CASCADE`, `course_id -> courses(id) ON DELETE CASCADE`
- **Constraints:** `UNIQUE (learner_id, course_id)`, `CHECK (status IN ('in_progress', 'completed'))`

### 7. `lesson_progress`
Persistent database record of completed lessons per learner.
- **PK:** `id SERIAL`
- **FKs:** `learner_id -> learners(id) ON DELETE CASCADE`, `lesson_id -> lessons(id) ON DELETE CASCADE`
- **Constraints:** `UNIQUE (learner_id, lesson_id)`

### 8. `assessments`
Module-wise quiz configuration (`1:1` with `course_modules`).
- **PK:** `id SERIAL`
- **FK:** `module_id UNIQUE REFERENCES course_modules(id) ON DELETE CASCADE`
- **Constraints:** `CHECK (passing_score BETWEEN 1 AND 100)`, `CHECK (max_attempts >= 0)`

### 9. `questions` & 10. `question_options`
Module quiz questions supporting `conceptual`, `output_prediction`, `code_identification`, `logical_reasoning`, and `coding_puzzle` types.
- `questions.expected_code_answer` and `question_options.is_correct` are stored strictly server-side and excluded from public `GET` endpoints.

### 11. `assessment_attempts`
Stores every graded module quiz submission (`score`, `total_questions`, `correct_answers`, `percentage`, `passed`, `submitted_answers JSONB`, `attempt_number`).

### 12. `final_exams`
Course final examination rules (`total_marks` default `100`, `passing_marks` default `60`, `question_count` default `50`, `marks_per_question` `2.00`, `duration_minutes` `60`, `max_attempts` `3`).
- **FK:** `course_id UNIQUE REFERENCES courses(id) ON DELETE CASCADE`
- **Constraint:** `CHECK (passing_marks > 0 AND passing_marks <= total_marks)`

### 13. `exam_questions`
Stores final exam question bank with JSONB `options` and server-only `correct_option` and `explanation`.

### 14. `exam_attempts`
Records every final exam evaluation (`marks_obtained`, `percentage`, `correct_count`, `incorrect_count`, `unanswered_count`, `passed`, `submitted_answers JSONB`).

### 15. `certificates`
Stores issued certificates.
- **PK:** `id SERIAL`
- **FKs:** `learner_id -> learners(id)`, `course_id -> courses(id)`, `exam_attempt_id -> exam_attempts(id) ON DELETE SET NULL`
- **Constraints:** `certificate_id UNIQUE`, `UNIQUE (learner_id, course_id)`, `CHECK (final_score >= 60 AND final_score <= 100)`

### 16. `course_feedback` & 17. `contact_messages`
Stores clearly flagged sample testimonials (`is_sample BOOLEAN`), learner course reviews (`CHECK (rating BETWEEN 1 AND 5)`), and support inquiries.
