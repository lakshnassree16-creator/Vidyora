# Vidyora Database Setup

This folder contains the PostgreSQL database schema, course seed dataset, and Task 4 authentication schema/seed scripts for **Vidyora**.

## Files

- `schema.sql` — Creates all 17 core platform tables, primary keys, foreign keys, check constraints, unique constraints, and indexes.
- `seed.sql` — Populates initial categories, 7 technical courses, 56 structured modules (8 per course), 112+ rich lessons, 56 module assessments (10 questions each = 560 questions), 7 final examinations (50 questions × 2 marks = 100 marks each = 350 exam questions), and sample course feedback.
- `auth_schema.sql` — *(Task 4)* Extends `learners` with `auth_user_id` and `role`, creates `roles`, adds secure `auth.users` profile sync & privilege-escalation triggers, and configures Row Level Security (RLS) policies.
- `auth_seed.sql` — *(Task 4)* Idempotently seeds `roles` (`student`, `admin`) without creating fake Auth users or hardcoded passwords.

## Execution Order

Always run scripts in this exact order:
1. `schema.sql`
2. `seed.sql`
3. `auth_schema.sql`
4. `auth_seed.sql`

### Supabase SQL Editor (Recommended for Task 4)
1. Open your Supabase project -> **SQL Editor** -> **New Query**.
2. Execute `database/schema.sql` and `database/seed.sql` (if setting up fresh).
3. In a new query, copy and execute `database/auth_schema.sql`.
4. In another query, copy and execute `database/auth_seed.sql`.

### Using `psql` (Local or Cloud PostgreSQL)

```bash
psql "$DATABASE_URL" -f database/schema.sql
psql "$DATABASE_URL" -f database/seed.sql
psql "$DATABASE_URL" -f database/auth_schema.sql
psql "$DATABASE_URL" -f database/auth_seed.sql
```
