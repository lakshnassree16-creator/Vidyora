/**
 * Vidyora Student Profile Logic (profile.html)
 */
document.addEventListener('DOMContentLoaded', async () => {
  const allowed = await VidyoraGuard.enforcePageProtection();
  if (!allowed) return;

  const container = document.getElementById('profile-page-container');

  function getInitials(name) {
    const parts = String(name || 'V').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  async function loadProfile() {
    container.innerHTML = `<div class="skeleton" style="height:170px; margin-bottom:1.5rem;"></div><div class="skeleton" style="height:280px;"></div>`;
    try {
      const res = await VidyoraAPI.getAuthProfile();
      const { profile, stats, certificates } = res.data;

      const joinedDate = new Date(profile.created_at).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });

      const avatarMarkup = profile.avatar_url
        ? `<img src="${VidyoraUI.escapeHtml(profile.avatar_url)}" alt="${VidyoraUI.escapeHtml(profile.full_name)}" />`
        : VidyoraUI.escapeHtml(getInitials(profile.full_name));

      const certsMarkup =
        certificates.length === 0
          ? `<div class="state-box"><p style="margin:0;">No certificates earned yet. Complete a course and pass the 100-mark final exam (60+/100).</p></div>`
          : `<div class="grid-2">
              ${certificates
                .map(
                  (cert) => `
                  <article class="card card-body" style="border-left: 4px solid var(--teal);">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.4rem;">
                      <span class="badge badge-success">Score: ${cert.final_score}/100</span>
                      <small style="color:var(--text-muted);">${VidyoraUI.escapeHtml(cert.certificate_id)}</small>
                    </div>
                    <h3 style="font-size:1.05rem;">${VidyoraUI.escapeHtml(cert.course_title)}</h3>
                    <p style="font-size:0.85rem; color:var(--text-muted); margin-bottom:0.75rem;">
                      Issued ${new Date(cert.issued_at).toLocaleDateString()}
                    </p>
                    <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
                      <button type="button" class="btn btn-primary btn-sm download-cert-btn" data-cert-id="${VidyoraUI.escapeHtml(cert.certificate_id)}">Download PDF</button>
                      <a href="verify-certificate.html?id=${encodeURIComponent(cert.certificate_id)}" class="btn btn-outline btn-sm">Verify</a>
                    </div>
                  </article>
                `
                )
                .join('')}
            </div>`;

      container.innerHTML = `
        <section class="profile-hero-card">
          <div class="profile-hero-left">
            <div class="profile-avatar-lg">${avatarMarkup}</div>
            <div>
              <div style="display:flex; flex-wrap:wrap; gap:0.45rem; margin-bottom:0.4rem;">
                <span class="badge" style="background:rgba(20,184,166,0.22); color:#5eead4; text-transform:capitalize;">${VidyoraUI.escapeHtml(profile.role)} Account</span>
                <span class="badge" style="background:rgba(255,255,255,0.14); color:#e2e8f0;">
                  ${profile.email_verified ? '✓ Email Verified' : 'Pending Verification'}
                </span>
              </div>
              <h1>${VidyoraUI.escapeHtml(profile.full_name)}</h1>
              <div class="profile-hero-meta">
                <span>${VidyoraUI.escapeHtml(profile.email)}</span>
                <span>•</span>
                <span>Member since ${VidyoraUI.escapeHtml(joinedDate)}</span>
              </div>
            </div>
          </div>
          <div style="display:flex; gap:0.65rem; flex-wrap:wrap;">
            <a href="dashboard.html" class="btn btn-teal btn-sm">My Learning</a>
            <button type="button" class="btn btn-outline btn-sm" id="profile-logout-btn" style="color:#ffffff; border-color:rgba(255,255,255,0.35); background:transparent;">Logout</button>
          </div>
        </section>

        <div class="grid-4" style="margin-bottom:2rem;">
          <div class="card stat-card"><span class="stat-label">Enrolled Courses</span><span class="stat-value" data-countup="${stats.enrolled_courses}">${stats.enrolled_courses}</span></div>
          <div class="card stat-card"><span class="stat-label">Completed Courses</span><span class="stat-value" data-countup="${stats.completed_courses}">${stats.completed_courses}</span></div>
          <div class="card stat-card"><span class="stat-label">Overall Progress</span><span class="stat-value">${stats.overall_progress_percent}%</span></div>
          <div class="card stat-card"><span class="stat-label">Certificates Earned</span><span class="stat-value" data-countup="${stats.certificates_earned}">${stats.certificates_earned}</span></div>
        </div>

        <div class="grid-2" style="gap:1.5rem; align-items:start;">
          <form id="profile-edit-form" class="card card-body">
            <h2>Profile Settings</h2>
            <p style="color:var(--text-muted); font-size:0.9rem; margin-bottom:1.1rem;">
              Update your display name (shown on earned certificates), bio, or avatar URL. Account role and email security are managed by the server.
            </p>
            <div class="form-group">
              <label for="prof-name">Full Name</label>
              <input id="prof-name" class="form-control" type="text" required minlength="3" maxlength="80" value="${VidyoraUI.escapeHtml(profile.full_name)}" />
            </div>
            <div class="form-group">
              <label for="prof-email">Email Address (Read-only)</label>
              <input id="prof-email" class="form-control" type="email" value="${VidyoraUI.escapeHtml(profile.email)}" disabled />
            </div>
            <div class="form-group">
              <label for="prof-avatar">Avatar Image URL (Optional)</label>
              <input id="prof-avatar" class="form-control" type="url" placeholder="https://example.com/avatar.png" value="${VidyoraUI.escapeHtml(profile.avatar_url || '')}" />
            </div>
            <div class="form-group">
              <label for="prof-bio">Learning Bio (Optional)</label>
              <textarea id="prof-bio" class="form-control" rows="3" maxlength="500" placeholder="Share your learning goals...">${VidyoraUI.escapeHtml(profile.bio || '')}</textarea>
            </div>
            <button type="submit" class="btn btn-primary" id="save-profile-btn">Save Profile Changes</button>
          </form>

          <div class="card card-body">
            <h2>Learning Progress Overview</h2>
            <p style="color:var(--text-muted); font-size:0.9rem;">
              You have completed <strong>${stats.completed_lessons}</strong> of <strong>${stats.total_enrolled_lessons}</strong> lessons across your enrolled courses.
            </p>
            <div class="progress-track" style="margin-bottom:1.5rem;">
              <div class="progress-fill" style="width:${stats.overall_progress_percent}%"></div>
            </div>
            <h3 style="font-size:1.1rem; margin-bottom:0.85rem;">Certificates Earned</h3>
            ${certsMarkup}
          </div>
        </div>
      `;

      VidyoraUI.animateCounters(container);

      document.getElementById('profile-logout-btn').addEventListener('click', () => {
        VidyoraAuth.logout({ redirectTo: 'index.html' });
      });

      document.querySelectorAll('.download-cert-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          VidyoraAPI.downloadCertificatePdf(btn.dataset.certId);
        });
      });

      document.getElementById('profile-edit-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const saveBtn = document.getElementById('save-profile-btn');
        const fullName = document.getElementById('prof-name').value.trim().replace(/\s+/g, ' ');
        const avatarUrl = document.getElementById('prof-avatar').value.trim();
        const bio = document.getElementById('prof-bio').value.trim();

        if (fullName.length < 3 || fullName.length > 80) {
          VidyoraUI.showToast('Full name must be between 3 and 80 characters.', 'error');
          return;
        }

        saveBtn.disabled = true;
        saveBtn.textContent = 'Saving...';
        try {
          await VidyoraAPI.updateAuthProfile({
            full_name: fullName,
            avatar_url: avatarUrl || null,
            bio: bio || null
          });
          await VidyoraAuth.refreshProfile();
          VidyoraUI.showToast('Profile updated successfully!');
          await loadProfile();
        } catch (err) {
          VidyoraUI.showToast(err.message, 'error');
          saveBtn.disabled = false;
          saveBtn.textContent = 'Save Profile Changes';
        }
      });
    } catch (err) {
      container.innerHTML = `<div class="state-box"><h3>Unable to Load Profile</h3><p>${VidyoraUI.escapeHtml(err.message)}</p></div>`;
    }
  }

  await loadProfile();
});
