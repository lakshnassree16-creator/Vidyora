const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const db = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { generateCertificateId } = require('../utils/generateCertificateId');
const { checkCertificateEligibility } = require('./progressService');

function buildVerificationUrl(certificateId, baseUrl) {
  const cleanBase = (baseUrl || process.env.PUBLIC_APP_URL || process.env.CLIENT_URL || 'http://localhost:5500')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');
  return `${cleanBase}/verify-certificate.html?id=${encodeURIComponent(certificateId)}`;
}

/**
 * Authorize, verify eligibility, and issue (or return existing) certificate in PostgreSQL.
 */
async function issueOrGetCertificate(learnerId, courseId, publicAppUrl) {
  return db.withTransaction(async (client) => {
    const learnerRes = await client.query('SELECT id, full_name, email FROM learners WHERE id = $1', [
      learnerId
    ]);
    if (learnerRes.rows.length === 0) {
      throw new AppError(404, 'Learner not found.', 'LEARNER_NOT_FOUND');
    }

    const courseRes = await client.query('SELECT id, title FROM courses WHERE id = $1', [courseId]);
    if (courseRes.rows.length === 0) {
      throw new AppError(404, 'Course not found.', 'COURSE_NOT_FOUND');
    }

    const learner = learnerRes.rows[0];
    const course = courseRes.rows[0];

    // Check if certificate already exists for this learner + course
    const existingRes = await client.query(
      'SELECT * FROM certificates WHERE learner_id = $1 AND course_id = $2',
      [learnerId, courseId]
    );
    if (existingRes.rows.length > 0) {
      return {
        certificate: existingRes.rows[0],
        newlyIssued: false
      };
    }

    // Enforce backend-only eligibility rules
    const eligibility = await checkCertificateEligibility(learnerId, courseId, client);
    if (!eligibility.eligible) {
      throw new AppError(
        403,
        `Certificate eligibility requirements not met: ${eligibility.reasons.join(' ')}`,
        'CERTIFICATE_NOT_ELIGIBLE',
        eligibility.reasons
      );
    }

    const bestAttempt = eligibility.summary.best_exam_attempt;
    const roundedScore = Math.round(Number(bestAttempt.marks_obtained));

    if (roundedScore < 60) {
      throw new AppError(
        403,
        'Minimum final examination score of 60/100 is required to earn a certificate.',
        'CERTIFICATE_SCORE_TOO_LOW'
      );
    }

    const certCode = generateCertificateId();
    const verificationUrl = buildVerificationUrl(certCode, publicAppUrl);

    const insertRes = await client.query(
      `INSERT INTO certificates
        (certificate_id, learner_id, course_id, exam_attempt_id, learner_name, course_title, final_score, verification_url, is_valid)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE)
       RETURNING *`,
      [
        certCode,
        learnerId,
        courseId,
        bestAttempt.id,
        learner.full_name,
        course.title,
        roundedScore,
        verificationUrl
      ]
    );

    // Ensure enrollment reflects completion
    await client.query(
      `INSERT INTO enrollments (learner_id, course_id, status, completed_at)
       VALUES ($1, $2, 'completed', NOW())
       ON CONFLICT (learner_id, course_id)
       DO UPDATE SET status = 'completed', completed_at = COALESCE(enrollments.completed_at, NOW())`,
      [learnerId, courseId]
    );

    return {
      certificate: insertRes.rows[0],
      newlyIssued: true
    };
  });
}

/**
 * Draw the Vidyora vector emblem directly onto the PDF canvas so it stays crisp at print DPI.
 */
function drawVidyoraLogoOnPdf(doc, centerX, topY, scale = 0.42) {
  doc.save();
  doc.translate(centerX - 60 * scale, topY);
  doc.scale(scale);

  // Outer V in Deep Navy (#172554)
  doc
    .path('M22 33 L35 33 L60 76 L79 44 L86 52 L60 97 Z')
    .fill('#172554');

  // Open Book Left Page in Indigo (#4F46E5)
  doc
    .path('M36 29 C46 31 53 35 58 43 L58 68 C50 56 43 44 36 29 Z')
    .fill('#4F46E5');

  // Open Book Right Page in Deep Indigo (#4338CA)
  doc
    .path('M84 31 C74 33 67 36 62 43 L62 68 C69 57 76 44 84 31 Z')
    .fill('#4338CA');

  // Upward Growth Arrow in Teal (#14B8A6)
  doc
    .path('M68 58 C74 48 80 39 86 30 L76 26 L101 16 L99 43 L91 37 C84 47 77 56 68 58 Z')
    .fill('#14B8A6');

  doc.restore();
}

/**
 * Generate a Landscape A4 PDF certificate buffer with embedded QR verification code.
 */
async function generateCertificatePdfBuffer(certificate) {
  const qrBuffer = await QRCode.toBuffer(certificate.verification_url, {
    type: 'png',
    width: 180,
    margin: 1,
    color: {
      dark: '#172554',
      light: '#FFFFFF'
    }
  });

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 0,
      info: {
        Title: `Vidyora Certificate - ${certificate.course_title}`,
        Author: 'Vidyora Learning Platform',
        Subject: `Certificate of Completion (${certificate.certificate_id})`
      }
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageW = doc.page.width; // ~841.89 pt
    const pageH = doc.page.height; // ~595.28 pt

    // Subtle cream/slate background
    doc.rect(0, 0, pageW, pageH).fill('#F8FAFC');

    // Inner white certificate sheet
    doc.rect(22, 22, pageW - 44, pageH - 44).fill('#FFFFFF');

    // Outer Navy Border
    doc
      .lineWidth(3)
      .strokeColor('#172554')
      .rect(22, 22, pageW - 44, pageH - 44)
      .stroke();

    // Inner Indigo Accent Frame
    doc
      .lineWidth(1.2)
      .strokeColor('#4F46E5')
      .rect(32, 32, pageW - 64, pageH - 64)
      .stroke();

    // Corner Teal Geometric Accents
    const cornerSize = 26;
    doc.fillColor('#14B8A6');
    // Top-left triangle
    doc.polygon([22, 22], [22 + cornerSize, 22], [22, 22 + cornerSize]).fill();
    // Top-right triangle
    doc.polygon([pageW - 22, 22], [pageW - 22 - cornerSize, 22], [pageW - 22, 22 + cornerSize]).fill();
    // Bottom-left triangle
    doc.polygon([22, pageH - 22], [22 + cornerSize, pageH - 22], [22, pageH - 22 - cornerSize]).fill();
    // Bottom-right triangle
    doc.polygon([pageW - 22, pageH - 22], [pageW - 22 - cornerSize, pageH - 22], [pageW - 22, pageH - 22 - cornerSize]).fill();

    // Top Header Band Accent Line
    doc.rect(pageW / 2 - 90, 44, 180, 3).fill('#14B8A6');

    // Brand Logo Emblem + Title
    drawVidyoraLogoOnPdf(doc, pageW / 2, 54, 0.44);

    doc
      .font('Helvetica-Bold')
      .fontSize(20)
      .fillColor('#172554')
      .text('VIDYORA', 0, 108, { align: 'center', characterSpacing: 4 });

    doc
      .font('Helvetica')
      .fontSize(9.5)
      .fillColor('#64748B')
      .text('LEARN WITHOUT LIMITS. GROW WITH KNOWLEDGE.', 0, 132, {
        align: 'center',
        characterSpacing: 1.5
      });

    // Main Certificate Heading
    doc
      .font('Helvetica-Bold')
      .fontSize(28)
      .fillColor('#4F46E5')
      .text('CERTIFICATE OF COMPLETION', 0, 162, {
        align: 'center',
        characterSpacing: 1.5
      });

    doc
      .font('Helvetica')
      .fontSize(12.5)
      .fillColor('#475569')
      .text('This certificate is proudly presented to', 0, 206, { align: 'center' });

    // Student Name
    doc
      .font('Helvetica-Bold')
      .fontSize(31)
      .fillColor('#172554')
      .text(certificate.learner_name, 60, 232, {
        align: 'center',
        width: pageW - 120
      });

    // Subtle underline under student name
    doc
      .lineWidth(1)
      .strokeColor('#CBD5E1')
      .moveTo(pageW / 2 - 190, 274)
      .lineTo(pageW / 2 + 190, 274)
      .stroke();

    doc
      .font('Helvetica')
      .fontSize(12.5)
      .fillColor('#475569')
      .text('for successfully completing the course', 0, 286, { align: 'center' });

    // Course Title
    doc
      .font('Helvetica-Bold')
      .fontSize(21)
      .fillColor('#1E293B')
      .text(certificate.course_title, 70, 310, {
        align: 'center',
        width: pageW - 140
      });

    // Score Highlight Pill
    doc
      .font('Helvetica')
      .fontSize(12.5)
      .fillColor('#475569')
      .text('with a final examination score of', 0, 344, { align: 'center' });

    const pillW = 160;
    const pillH = 30;
    const pillX = pageW / 2 - pillW / 2;
    const pillY = 365;
    doc.roundedRect(pillX, pillY, pillW, pillH, 15).fill('#EEF2FF');
    doc.roundedRect(pillX, pillY, pillW, pillH, 15).lineWidth(1).strokeColor('#4F46E5').stroke();

    doc
      .font('Helvetica-Bold')
      .fontSize(15)
      .fillColor('#172554')
      .text(`${certificate.final_score}/100`, pillX, pillY + 7, {
        width: pillW,
        align: 'center'
      });

    doc
      .font('Helvetica')
      .fontSize(11)
      .fillColor('#64748B')
      .text('Having successfully completed the prescribed learning modules and final assessment.', 70, 408, {
        align: 'center',
        width: pageW - 140
      });

    // Footer Section: Left = Metadata | Center = Signature | Right = QR Code
    const footerY = 455;
    const formattedDate = new Date(certificate.issued_at).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    // Left: Certificate ID & Date
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor('#64748B')
      .text('CERTIFICATE ID', 64, footerY);
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor('#172554')
      .text(certificate.certificate_id, 64, footerY + 14);

    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor('#64748B')
      .text('DATE OF COMPLETION', 64, footerY + 40);
    doc
      .font('Helvetica')
      .fontSize(11)
      .fillColor('#1E293B')
      .text(formattedDate, 64, footerY + 54);

    // Center: Signature
    doc
      .font('Helvetica-Oblique')
      .fontSize(17)
      .fillColor('#172554')
      .text('Vidyora Academic Board', pageW / 2 - 120, footerY + 12, {
        width: 240,
        align: 'center'
      });
    doc
      .lineWidth(1)
      .strokeColor('#94A3B8')
      .moveTo(pageW / 2 - 105, footerY + 38)
      .lineTo(pageW / 2 + 105, footerY + 38)
      .stroke();
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor('#1E293B')
      .text('Authorized Signature', pageW / 2 - 110, footerY + 45, {
        width: 220,
        align: 'center'
      });
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor('#64748B')
      .text('Vidyora Learning Platform', pageW / 2 - 110, footerY + 59, {
        width: 220,
        align: 'center'
      });

    // Right: QR Verification Block
    const qrSize = 72;
    const qrX = pageW - 64 - qrSize;
    const qrY = footerY - 8;
    doc.image(qrBuffer, qrX, qrY, { width: qrSize, height: qrSize });
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#64748B')
      .text('Scan to Verify', qrX - 8, qrY + qrSize + 4, {
        width: qrSize + 16,
        align: 'center'
      });

    doc.end();
  });
}

module.exports = {
  buildVerificationUrl,
  issueOrGetCertificate,
  generateCertificatePdfBuffer
};
