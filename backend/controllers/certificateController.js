const db = require('../config/database');
const { sendSuccess } = require('../utils/apiResponse');
const { AppError } = require('../middleware/errorHandler');
const {
  issueOrGetCertificate,
  generateCertificatePdfBuffer
} = require('../services/certificateService');
const { checkCertificateEligibility } = require('../services/progressService');

/**
 * POST /api/certificates/generate
 * Verifies all completion & >=60/100 exam score rules server-side before issuing a certificate.
 */
async function generateCertificate(req, res, next) {
  try {
    const requestedLearnerId = req.body.learner_id !== undefined ? Number(req.body.learner_id) : null;
    if (
      requestedLearnerId !== null &&
      requestedLearnerId !== req.user.id &&
      req.user.role !== 'admin'
    ) {
      throw new AppError(403, 'Cannot generate certificates for another student.', 'FORBIDDEN');
    }
    const learnerId =
      req.user.role === 'admin' && Number.isInteger(requestedLearnerId) && requestedLearnerId > 0
        ? requestedLearnerId
        : req.user.id;
    const courseId = Number(req.body.course_id);
    const publicAppUrl = req.headers.origin || process.env.PUBLIC_APP_URL || process.env.CLIENT_URL;

    const { certificate, newlyIssued } = await issueOrGetCertificate(
      learnerId,
      courseId,
      publicAppUrl
    );

    return sendSuccess(
      res,
      newlyIssued ? 201 : 200,
      newlyIssued
        ? 'Certificate generated successfully'
        : 'Existing verified certificate retrieved',
      {
        ...certificate,
        download_url: `/api/certificates/${encodeURIComponent(certificate.certificate_id)}/download`
      }
    );
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/certificates/eligibility?courseId=1
 * SECURITY: Always checks eligibility for the verified authenticated student (req.user.id).
 */
async function checkEligibility(req, res, next) {
  try {
    const requestedLearnerId = req.query.learnerId ? Number(req.query.learnerId) : null;
    if (
      requestedLearnerId !== null &&
      requestedLearnerId !== req.user.id &&
      req.user.role !== 'admin'
    ) {
      throw new AppError(403, 'Cannot inspect certificate eligibility for another student.', 'FORBIDDEN');
    }
    const learnerId =
      req.user.role === 'admin' && Number.isInteger(requestedLearnerId) && requestedLearnerId > 0
        ? requestedLearnerId
        : req.user.id;
    const courseId = Number(req.query.courseId);

    if (!Number.isInteger(courseId) || courseId <= 0) {
      throw new AppError(400, 'Valid numeric courseId query param is required.', 'INVALID_PARAMS');
    }

    const result = await checkCertificateEligibility(learnerId, courseId);
    const existingCertRes = await db.query(
      'SELECT * FROM certificates WHERE learner_id = $1 AND course_id = $2',
      [learnerId, courseId]
    );

    return sendSuccess(res, 200, 'Certificate eligibility evaluated', {
      ...result,
      existing_certificate: existingCertRes.rows[0] || null
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/certificates/verify/:certificateId
 * Public verification endpoint — intentionally omits private email or learner account details.
 */
async function verifyCertificate(req, res, next) {
  try {
    const certId = String(req.params.certificateId || '').trim();
    if (!certId || certId.length < 4) {
      throw new AppError(400, 'Valid certificateId is required.', 'INVALID_CERTIFICATE_ID');
    }

    const result = await db.query(
      `SELECT certificate_id, learner_name, course_title, final_score, issued_at, verification_url, is_valid
       FROM certificates
       WHERE UPPER(certificate_id) = UPPER($1)`,
      [certId]
    );

    if (result.rows.length === 0) {
      return sendSuccess(res, 200, 'Certificate verification completed', {
        valid: false,
        certificate_id: certId,
        message: 'No matching certificate found in Vidyora records.'
      });
    }

    const cert = result.rows[0];
    return sendSuccess(res, 200, 'Certificate verified successfully', {
      valid: Boolean(cert.is_valid),
      certificate_id: cert.certificate_id,
      student_name: cert.learner_name,
      course_title: cert.course_title,
      final_score: cert.final_score,
      score_display: `${cert.final_score}/100`,
      issued_at: cert.issued_at,
      verification_url: cert.verification_url
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/certificates/:certificateId/download
 * Streams a freshly rendered Landscape A4 PDF certificate.
 */
async function downloadCertificatePdf(req, res, next) {
  try {
    const certId = String(req.params.certificateId || '').trim();
    const result = await db.query(
      'SELECT * FROM certificates WHERE UPPER(certificate_id) = UPPER($1) AND is_valid = TRUE',
      [certId]
    );

    if (result.rows.length === 0) {
      throw new AppError(404, 'Certificate not found or invalid.', 'CERTIFICATE_NOT_FOUND');
    }

    const certificate = result.rows[0];
    // SECURITY: Personal PDF downloads are restricted to the certificate owner or an admin
    if (req.user.role !== 'admin' && certificate.learner_id !== req.user.id) {
      throw new AppError(
        403,
        'You do not have permission to download another student\'s certificate.',
        'FORBIDDEN'
      );
    }

    const pdfBuffer = await generateCertificatePdfBuffer(certificate);

    const safeFileName = `Vidyora-Certificate-${certificate.certificate_id}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/certificates (Admin demo overview)
 */
async function listCertificatesAdmin(req, res, next) {
  try {
    const rows = await db.query(
      `SELECT cert.certificate_id, cert.learner_name, cert.course_title, cert.final_score, cert.issued_at, cert.is_valid,
              c.slug AS course_slug
       FROM certificates cert
       INNER JOIN courses c ON c.id = cert.course_id
       ORDER BY cert.issued_at DESC
       LIMIT 100`
    );
    return sendSuccess(res, 200, 'Certificates retrieved successfully', rows.rows);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  generateCertificate,
  checkEligibility,
  verifyCertificate,
  downloadCertificatePdf,
  listCertificatesAdmin
};
