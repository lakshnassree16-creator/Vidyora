/**
 * Vidyora Student Dashboard Logic (dashboard.html)
 */
document.addEventListener('DOMContentLoaded', async () => {
  const container = document.getElementById('dashboard-container');

  async function renderDashboard() {
    const learner = VidyoraUI.getActiveLearner();
    if (!learner) {
      container.innerHTML = `
        <div class="card card-body" style="max-width:620px; margin:2rem auto; text-align:center;">
          <span class="badge badge-indigo" style="margin:0 auto 0.75rem;">Pre-Authentication Onboarding (Task 3)</span>
          <h2>Welcome to Your Vidyora Dashboard</h2>
          <p style="color:var(--text-muted);">
            Identify yourself with your name and email to load your enrolled courses, module assessments, final exam scores, and downloadable certificates from PostgreSQL.
          </p>
          <div style="display:flex; justify-content:center; gap:0.75rem; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="dash-identify-btn">Set Learner Profile</button>
            <a href="courses.html" class="btn btn-outline">Browse Free Courses</a>
          </div>
        </div>
      `;
      document.getElementById('dash-identify-btn').addEventListener('click', () => {
        VidyoraUI.openLearnerModal(null, () => renderDashboard());
      });
      return;
    }

    container.innerHTML = `<div class="skeleton" style="height: 220px; margin-bottom:1.5rem;"></div><div class="skeleton" style="height: 280px;"></div>`;

    try {
      const res = await VidyoraAPI.getDashboard(learner.id);
      const data = res.data;
      const stats = data.stats;

      const enrolledHtml =
        data.enrolled_courses.length === 0
          ? `<div class="state-box"><h3>No Courses Started Yet</h3><p>Explore our 7 free technical courses and start learning today.</p><a href="courses.html" class="btn btn-primary">Explore Courses</a></div>`
          : `<div class="grid-2">
              ${data.enrolled_courses
                .map(
                  (c) => `
                  <article class="card card-body">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
                      <span class="badge badge-indigo">${VidyoraUI.escapeHtml(c.category_name)}</span>
                      <span class="badge ${c.status === 'completed' || c.passed_final_exam ? 'badge-success' : 'badge-neutral'}">
                        ${c.status === 'completed' ? 'Completed' : 'In Progress'}
                      </span>
                    </div>
                    <h3 style="font-size:1.15rem;">${VidyoraUI.escapeHtml(c.title)}</h3>
                    <div style="font-size:0.86rem; color:var(--text-muted); margin-bottom:0.4rem;">
                      Lessons: ${c.completed_lessons}/${c.total_lessons} (${c.lesson_completion_percent}%) •
                      Module Quizzes Passed: ${c.mandatory_assessments_passed}/${c.mandatory_assessments_total}
                    </div>
                    <div class="progress-track" style="margin-bottom:0.9rem;">
                      <div class="progress-fill" style="width:${c.lesson_completion_percent}%"></div>
                    </div>
                    <div style="display:flex; flex-wrap:wrap; gap:0.5rem;">
                      <a href="learning.html?courseId=${c.course_id}" class="btn btn-primary btn-sm">Continue Learning</a>
                      <a href="final-exam.html?courseId=${c.course_id}" class="btn btn-outline btn-sm">Final Exam</a>
                      ${c.passed_final_exam ? `<a href="certificate.html?courseId=${c.course_id}" class="btn btn-teal btn-sm">Certificate</a>` : ''}
                    </div>
                  </article>
                `
                )
                .join('')}
            </div>`;

      const certsHtml =
        data.certificates.length === 0
          ? `<p style="color:var(--text-muted);">No certificates earned yet. Complete a course and score at least 60/100 in its final exam to earn your PDF certificate.</p>`
          : `<div class="grid-2">
              ${data.certificates
                .map(
                  (cert) => `
                  <article class="card card-body" style="border-left: 4px solid var(--teal);">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.4rem;">
                      <span class="badge badge-success">Score: ${cert.final_score}/100</span>
                      <small style="color:var(--text-muted);">${VidyoraUI.escapeHtml(cert.certificate_id)}</small>
                    </div>
                    <h3 style="font-size:1.1rem;">${VidyoraUI.escapeHtml(cert.course_title)}</h3>
                    <p style="font-size:0.86rem; color:var(--text-muted); margin-bottom:0.85rem;">
                      Issued on ${new Date(cert.issued_at).toLocaleDateString()}
                    </p>
                    <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
                      <a href="${VidyoraAPI.getCertificateDownloadUrl(cert.certificate_id)}" class="btn btn-primary btn-sm" download>Download PDF</a>
                      <a href="verify-certificate.html?id=${encodeURIComponent(cert.certificate_id)}" class="btn btn-outline btn-sm">Verify</a>
                    </div>
                  </article>
                `
                )
                .join('')}
            </div>`;

      const examsRows = (data.exam_scores || [])
        .map(
          (ex) => `
          <tr>
            <td><strong>${VidyoraUI.escapeHtml(ex.course_title)}</strong></td>
            <td>${ex.marks_obtained}/${ex.total_marks} (${ex.percentage}%)</td>
            <td><span class="badge ${ex.passed ? 'badge-success' : 'badge-danger'}">${ex.passed ? 'PASS' : 'FAIL'}</span></td>
            <td>#${ex.attempt_number}</td>
            <td>${new Date(ex.submitted_at).toLocaleDateString()}</td>
          </tr>
        `
        )
        .join('');

      const assessmentRows = (data.recent_assessments || [])
        .map(
          (aa) => `
          <tr>
            <td>${VidyoraUI.escapeHtml(aa.course_title)}</td>
            <td>${VidyoraUI.escapeHtml(aa.module_title)}</td>
            <td>${aa.correct_answers}/${aa.total_questions} (${aa.percentage}%)</td>
            <td><span class="badge ${aa.passed ? 'badge-success' : 'badge-warning'}">${aa.passed ? 'Passed' : 'Retry'}</span></td>
          </tr>
        `
        )
        .join('');

      container.innerHTML = `
        <div class="dashboard-header">
          <div>
            <h1 style="margin-bottom:0.25rem;">Welcome back, ${VidyoraUI.escapeHtml(data.learner.full_name)}</h1>
            <p style="color:var(--text-muted); margin:0;">Active Profile: ${VidyoraUI.escapeHtml(data.learner.email)}</p>
          </div>
          <div style="display:flex; gap:0.65rem; flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="switch-learner-btn">Switch Profile</button>
            <a href="courses.html" class="btn btn-primary btn-sm">Explore More Courses</a>
          </div>
        </div>

        <div class="grid-4">
          <div class="card stat-card"><span class="stat-label">Total Enrolled</span><span class="stat-value">${stats.total_enrolled}</span></div>
          <div class="card stat-card"><span class="stat-label">In Progress</span><span class="stat-value">${stats.in_progress_courses}</span></div>
          <div class="card stat-card"><span class="stat-label">Completed</span><span class="stat-value">${stats.completed_courses}</span></div>
          <div class="card stat-card"><span class="stat-label">Certificates Earned</span><span class="stat-value">${stats.certificates_earned}</span></div>
        </div>

        <section class="dashboard-section">
          <h2>Continue Learning</h2>
          ${enrolledHtml}
        </section>

        <section class="dashboard-section">
          <h2>Earned Certificates</h2>
          ${certsHtml}
        </section>

        <section class="dashboard-section">
          <h2>Final Examination Scores</h2>
          <div class="card card-body table-wrap">
            ${
              examsRows
                ? `<table class="data-table"><thead><tr><th>Course</th><th>Score</th><th>Status</th><th>Attempt</th><th>Date</th></tr></thead><tbody>${examsRows}</tbody></table>`
                : '<p style="color:var(--text-muted); margin:0;">No final examinations attempted yet.</p>'
            }
          </div>
        </section>

        <section class="dashboard-section">
          <h2>Recent Module Assessments</h2>
          <div class="card card-body table-wrap">
            ${
              assessmentRows
                ? `<table class="data-table"><thead><tr><th>Course</th><th>Module</th><th>Score</th><th>Status</th></tr></thead><tbody>${assessmentRows}</tbody></table>`
                : '<p style="color:var(--text-muted); margin:0;">No module assessments attempted yet.</p>'
            }
          </div>
        </section>
      `;

      document.getElementById('switch-learner-btn').addEventListener('click', () => {
        VidyoraUI.openLearnerModal(null, () => renderDashboard());
      });
    } catch (err) {
      container.innerHTML = `<div class="state-box"><h3>Unable to Load Dashboard</h3><p>${VidyoraUI.escapeHtml(err.message)}</p></div>`;
    }
  }

  renderDashboard();
});
