# Vidyora Certificate Generation & Verification Architecture

## 1. Eligibility Rules (Enforced Strictly on Backend)

Before issuing a certificate via `POST /api/certificates/generate`, `progressService.checkCertificateEligibility()` verifies all three conditions directly against PostgreSQL:

1. **Mandatory Module Lessons Completed:** Every lesson belonging to modules marked `is_mandatory = TRUE` must have `is_completed = TRUE` in `lesson_progress` for that learner.
2. **Mandatory Module Assessments Passed:** Every module assessment belonging to a mandatory module must have at least one passing attempt (`passed = TRUE`) in `assessment_attempts`.
3. **Final Examination Passing Score (`>= 60/100`):** The learner must have at least one attempt in `exam_attempts` with `passed = TRUE` and `marks_obtained >= passing_marks` (default `60`).

If any requirement is unmet, the backend rejects the request with `403 CERTIFICATE_NOT_ELIGIBLE` and returns the specific remaining requirements.

---

## 2. Uniqueness & Integrity

- **One Certificate Per Learner & Course:** Enforced at the database level via `UNIQUE (learner_id, course_id)` on `certificates`. Repeated requests return the existing verified certificate instead of creating duplicates.
- **Database Score Guardrail:** A database constraint `CHECK (final_score >= 60 AND final_score <= 100)` guarantees no certificate with a failing score can ever exist.
- **Unique Certificate ID:** Generated server-side in `backend/utils/generateCertificateId.js` using cryptographically random bytes (`VID-YYYY-XXXXXXXX`).
- **No Frontend Trust:** Student name, course title, and `final_score` are read directly from PostgreSQL `learners`, `courses`, and `exam_attempts` tables inside a database transaction—never accepted from the client request body.

---

## 3. Landscape A4 PDF Rendering (`PDFKit` + `QRCode`)

When a user downloads `GET /api/certificates/:certificateId/download`, `certificateService.generateCertificatePdfBuffer()`:
1. Generates a high-contrast QR code PNG buffer encoding `certificate.verification_url` (`<PUBLIC_APP_URL>/verify-certificate.html?id=<CERTIFICATE_ID>`).
2. Creates a Landscape A4 PDF (`841.89 × 595.28 pt`) featuring:
   - Vidyora navy (`#172554`), indigo (`#4F46E5`), and teal (`#14B8A6`) double borders and geometric corner accents
   - Crisp vector Vidyora emblem drawn natively in PDFKit paths
   - Recipient name, course title, and exact `final_score/100` badge
   - Unique Certificate ID, completion date, authorized signature block, and embedded QR code

---

## 4. Public Verification (`GET /api/certificates/verify/:certificateId`)

Anyone can scan the QR code or enter a Certificate ID at `verify-certificate.html` to verify:
- Validity (`valid: true/false`)
- Student Name (`student_name`)
- Course Title (`course_title`)
- Final Score (`score_display`, e.g., `82/100`)
- Issue Date (`issued_at`)
- Certificate ID (`certificate_id`)

Private learner information such as email address is intentionally omitted.
