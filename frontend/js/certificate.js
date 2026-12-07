/**
 * Vidyora Certificate Generation & Public Verification Logic
 * Supports both certificate.html and verify-certificate.html
 */
document.addEventListener('DOMContentLoaded', async () => {
  const page = document.body.dataset.page;

  if (page === 'certificate') {
    await initCertificatePage();
  } else if (page === 'verify-certificate') {
    await initVerifyPage();
  }
});

async function initCertificatePage() {
  const container = document.getElementById('certificate-page-container');
  const params = new URLSearchParams(window.location.search);
  const courseId = Number(params.get('courseId'));
  const certIdParam = params.get('id');

  // Direct verification/view if cert ID passed
  if (certIdParam && !courseId) {
    try {
      const res = await VidyoraAPI.verifyCertificate(certIdParam);
      if (!res.data.valid) {
        container.innerHTML = `<div class="state-box"><h3>Certificate Not Found</h3><p>No valid certificate matches ID ${VidyoraUI.escapeHtml(certIdParam)}.</p><a href="dashboard.html" class="btn btn-primary">Go to Dashboard</a></div>`;
        return;
      }
      renderCertificatePreview(container, {
        certificate_id: res.data.certificate_id,
        learner_name: res.data.student_name,
        course_title: res.data.course_title,
        final_score: res.data.final_score,
        issued_at: res.data.issued_at,
        verification_url: res.data.verification_url
      });
      return;
    } catch (err) {
      container.innerHTML = `<div class="state-box"><h3>Error Loading Certificate</h3><p>${VidyoraUI.escapeHtml(err.message)}</p></div>`;
      return;
    }
  }

  if (!Number.isInteger(courseId) || courseId <= 0) {
    container.innerHTML = `
      <div class="state-box">
        <h3>Select a Completed Course</h3>
        <p>Visit your Student Dashboard or complete a course final exam (60+/100) to generate your certificate.</p>
        <a href="dashboard.html" class="btn btn-primary">Open Dashboard</a>
      </div>
    `;
    return;
  }

  async function evaluateAndRender(learner) {
    container.innerHTML = `<div class="skeleton" style="height:360px;"></div>`;
    try {
      const res = await VidyoraAPI.checkEligibility(learner.id, courseId);
      const data = res.data;

      if (data.existing_certificate) {
        renderCertificatePreview(container, data.existing_certificate);
        return;
      }

      if (!data.eligible) {
        container.innerHTML = `
          <div class="card card-body" style="max-width:720px; margin:0 auto;">
            <span class="badge badge-warning" style="width:fit-content; margin-bottom:0.65rem;">Requirements Incomplete</span>
            <h2>Certificate Eligibility Check</h2>
            <p style="color:var(--text-muted);">
              Vidyora issues certificates only after all mandatory modules, module assessments, and the 100-mark final examination (minimum 60/100) are completed.
            </p>
            <ul style="color:var(--danger); margin-bottom:1.25rem; padding-left:1.25rem;">
              ${(data.reasons || []).map((r) => `<li>${VidyoraUI.escapeHtml(r)}</li>`).join('')}
            </ul>
            <div style="display:flex; flex-wrap:wrap; gap:0.75rem;">
              <a href="learning.html?courseId=${courseId}" class="btn btn-outline">Continue Classroom</a>
              <a href="final-exam.html?courseId=${courseId}" class="btn btn-primary">Take Final Exam</a>
            </div>
          </div>
        `;
        return;
      }

      container.innerHTML = `
        <div class="card card-body" style="max-width:720px; margin:0 auto; text-align:center;">
          <span class="badge badge-success" style="margin-bottom:0.65rem;">✓ All Requirements Verified</span>
          <h2>You Are Eligible for Your Certificate!</h2>
          <p style="color:var(--text-muted);">
            Best Final Exam Score: <strong>${data.summary.best_exam_attempt.marks_obtained}/100</strong><br />
            Recipient Name: <strong>${VidyoraUI.escapeHtml(learner.full_name)}</strong>
          </p>
          <button type="button" class="btn btn-teal btn-lg" id="generate-cert-btn">Generate Official Certificate</button>
        </div>
      `;

      document.getElementById('generate-cert-btn').addEventListener('click', async (e) => {
        const btn = e.target;
        btn.disabled = true;
        btn.textContent = 'Generating Certificate...';
        try {
          const genRes = await VidyoraAPI.generateCertificate({
            learner_id: learner.id,
            course_id: courseId
          });
          VidyoraUI.showToast('Certificate generated and saved to PostgreSQL!');
          renderCertificatePreview(container, genRes.data);
        } catch (err) {
          VidyoraUI.showToast(err.message, 'error');
          btn.disabled = false;
          btn.textContent = 'Generate Official Certificate';
        }
      });
    } catch (err) {
      container.innerHTML = `<div class="state-box"><h3>Eligibility Check Failed</h3><p>${VidyoraUI.escapeHtml(err.message)}</p></div>`;
    }
  }

  const activeLearner = VidyoraUI.getActiveLearner();
  if (!activeLearner) {
    container.innerHTML = `
      <div class="state-box">
        <h3>Identify Your Learner Profile</h3>
        <p>Please enter the name and email associated with your course progress and final examination.</p>
        <button type="button" class="btn btn-primary" id="cert-identify-btn">Enter Learner Details</button>
      </div>
    `;
    document.getElementById('cert-identify-btn').addEventListener('click', () => {
      VidyoraUI.openLearnerModal(courseId, (learner) => evaluateAndRender(learner));
    });
    return;
  }

  await evaluateAndRender(activeLearner);
}

function renderCertificatePreview(container, cert) {
  const issuedDate = new Date(cert.issued_at).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
  const pdfDownloadUrl = VidyoraAPI.getCertificateDownloadUrl(cert.certificate_id);
  const verifyPageUrl = `verify-certificate.html?id=${encodeURIComponent(cert.certificate_id)}`;

  container.innerHTML = `
    <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:1rem; max-width:920px; margin:0 auto 1.5rem;">
      <div>
        <h1 style="font-size:1.6rem; margin-bottom:0.2rem;">Your Verified Vidyora Certificate</h1>
        <p style="color:var(--text-muted); margin:0;">Certificate ID: <strong>${VidyoraUI.escapeHtml(cert.certificate_id)}</strong></p>
      </div>
      <div style="display:flex; flex-wrap:wrap; gap:0.65rem;">
        <a href="${pdfDownloadUrl}" class="btn btn-primary" download>⬇ Download Official PDF</a>
        <a href="${verifyPageUrl}" class="btn btn-outline">Public Verification Link</a>
      </div>
    </div>

    <div class="certificate-frame">
      <div class="certificate-brand-row">
        <img src="assets/images/logo.svg" alt="Vidyora Logo" />
        <div style="font-family:var(--font-heading); font-weight:700; letter-spacing:0.2em; color:#172554;">VIDYORA</div>
        <div style="font-size:0.75rem; color:#64748B; letter-spacing:0.1em;">LEARN WITHOUT LIMITS. GROW WITH KNOWLEDGE.</div>
      </div>

      <h2 class="certificate-heading">CERTIFICATE OF COMPLETION</h2>
      <p style="color:#475569;">This certificate is proudly presented to</p>
      <div class="certificate-recipient">${VidyoraUI.escapeHtml(cert.learner_name)}</div>
      <p style="color:#475569; margin-top:0.5rem;">for successfully completing the course</p>
      <div class="certificate-course-title">${VidyoraUI.escapeHtml(cert.course_title)}</div>
      <p style="color:#475569; margin-bottom:0.2rem;">with a final examination score of</p>
      <div class="certificate-score-pill">${cert.final_score}/100</div>
      <p style="color:#64748B; font-size:0.92rem; max-width:600px; margin:0.5rem auto 0;">
        Having successfully completed the prescribed learning modules and final assessment.
      </p>

      <div class="certificate-footer-grid">
        <div>
          <div style="font-size:0.75rem; color:#64748B; font-weight:700;">CERTIFICATE ID</div>
          <div style="font-weight:700; color:#172554; margin-bottom:0.65rem;">${VidyoraUI.escapeHtml(cert.certificate_id)}</div>
          <div style="font-size:0.75rem; color:#64748B; font-weight:700;">DATE OF COMPLETION</div>
          <div style="color:#1E293B;">${VidyoraUI.escapeHtml(issuedDate)}</div>
        </div>
        <div class="certificate-sig">
          <div class="certificate-sig-script">Vidyora Academic Board</div>
          <div style="font-size:0.85rem; font-weight:700; color:#1E293B;">Authorized Signature</div>
          <div style="font-size:0.78rem; color:#64748B;">Vidyora Learning Platform</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:0.78rem; color:#64748B; margin-bottom:0.35rem;">QR Verification Included in PDF</div>
          <a href="${verifyPageUrl}" style="font-size:0.82rem; font-weight:600;">Verify Authenticity →</a>
        </div>
      </div>
    </div>
  `;
}

async function initVerifyPage() {
  const form = document.getElementById('verify-cert-form');
  const input = document.getElementById('verify-cert-input');
  const resultBox = document.getElementById('verify-result-box');

  async function runVerify(certId) {
    if (!certId) return;
    resultBox.innerHTML = `<div class="skeleton" style="height: 180px;"></div>`;
    try {
      const res = await VidyoraAPI.verifyCertificate(certId);
      const data = res.data;

      if (!data.valid) {
        resultBox.innerHTML = `
          <div class="card card-body" style="border:2px solid var(--danger);">
            <span class="badge badge-danger" style="width:fit-content; margin-bottom:0.6rem;">✕ INVALID OR NOT FOUND</span>
            <h3>Certificate Could Not Be Verified</h3>
            <p style="color:var(--text-muted); margin:0;">No authentic active Vidyora certificate matches ID <strong>${VidyoraUI.escapeHtml(certId)}</strong>.</p>
          </div>
        `;
        return;
      }

      const issuedDate = new Date(data.issued_at).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });

      resultBox.innerHTML = `
        <div class="card card-body" style="border:2px solid var(--teal);">
          <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:0.75rem; margin-bottom:1rem;">
            <span class="badge badge-success" style="font-size:0.9rem;">✓ VERIFIED AUTHENTIC CERTIFICATE</span>
            <a href="${VidyoraAPI.getCertificateDownloadUrl(data.certificate_id)}" class="btn btn-primary btn-sm" download>Download PDF</a>
          </div>
          <div class="grid-2" style="gap:1rem;">
            <div>
              <small style="color:var(--text-muted);">Student Name</small>
              <div style="font-size:1.15rem; font-weight:700;">${VidyoraUI.escapeHtml(data.student_name)}</div>
            </div>
            <div>
              <small style="color:var(--text-muted);">Course Title</small>
              <div style="font-size:1.15rem; font-weight:700;">${VidyoraUI.escapeHtml(data.course_title)}</div>
            </div>
            <div>
              <small style="color:var(--text-muted);">Final Examination Score</small>
              <div style="font-size:1.15rem; font-weight:700; color:var(--indigo);">${VidyoraUI.escapeHtml(data.score_display)}</div>
            </div>
            <div>
              <small style="color:var(--text-muted);">Issue Date & ID</small>
              <div><strong>${VidyoraUI.escapeHtml(issuedDate)}</strong> • ${VidyoraUI.escapeHtml(data.certificate_id)}</div>
            </div>
          </div>
        </div>
      `;
    } catch (err) {
      resultBox.innerHTML = `<div class="state-box"><h3>Verification Error</h3><p>${VidyoraUI.escapeHtml(err.message)}</p></div>`;
    }
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = input.value.trim();
    if (id) {
      const qs = new URLSearchParams({ id });
      window.history.replaceState({}, '', `${window.location.pathname}?${qs.toString()}`);
      runVerify(id);
    }
  });

  const params = new URLSearchParams(window.location.search);
  const initialId = params.get('id');
  if (initialId) {
    input.value = initialId;
    runVerify(initialId);
  }
}
