# Vidyora Database Setup

This folder contains the PostgreSQL database schema and initial seed dataset for **Vidyora**.

## Files

- `schema.sql` — Creates all 17 tables, primary keys, foreign keys, check constraints, unique constraints, and indexes.
- `seed.sql` — Populates initial categories, 7 technical courses, 56 structured modules (8 per course), 112+ rich lessons, 56 module assessments (10 questions each = 560 questions), 7 final examinations (50 questions × 2 marks = 100 marks each = 350 exam questions), and sample course feedback.

## Execution Order

Always run `schema.sql` first, followed by `seed.sql`.

### Using `psql` (Local or Cloud PostgreSQL)

```bash
# 1. Create database (for local PostgreSQL)
createdb vidyora_db

# 2. Apply schema
psql -d vidyora_db -f database/schema.sql

# 3. Seed initial data
psql -d vidyora_db -f database/seed.sql
```

### Using a Remote `DATABASE_URL` (Render, Neon, Supabase)

```bash
psql "$DATABASE_URL" -f database/schema.sql
psql "$DATABASE_URL" -f database/seed.sql
```

> **Note:** Local database records are never automatically transferred to production. Execute both SQL files against your production `DATABASE_URL` during deployment.
