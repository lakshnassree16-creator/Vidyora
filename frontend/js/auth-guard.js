/**
 * Vidyora Frontend Route Guard
 * Protects private learning, assessment, dashboard, certificate, profile, and admin pages.
 * NOTE: Backend Express APIs enforce independent JWT & RBAC authorization on every request.
 */
window.VidyoraGuard = (() => {
  function buildLoginRedirectUrl(targetUrl) {
    const destination = targetUrl || window.location.href;
    return `login.html?redirect=${encodeURIComponent(destination)}`;
  }

  async function enforcePageProtection() {
    const body = document.body;
    const requiresAuth = body && body.dataset.requiresAuth === 'true';
    const requiredRole = body && body.dataset.requireRole ? body.dataset.requireRole : null;

    if (!requiresAuth && !requiredRole) {
      return true;
    }

    if (!window.VidyoraAuth) {
      window.location.replace(buildLoginRedirectUrl());
      return false;
    }

    await window.VidyoraAuth.ready();

    if (!window.VidyoraAuth.isAuthenticated()) {
      window.location.replace(buildLoginRedirectUrl());
      return false;
    }

    const user = window.VidyoraAuth.getCurrentUser();
    if (requiredRole && (!user || user.role !== requiredRole)) {
      const mainEl = document.querySelector('main');
      if (mainEl) {
        mainEl.innerHTML = `
          <section class="section">
            <div class="container" style="max-width:620px;">
              <div class="state-box" style="border-color: var(--danger);">
                <span class="badge badge-danger" style="margin-bottom:0.75rem;">403 • Access Restricted</span>
                <h2>Administrator Access Required</h2>
                <p>This area is restricted to authorized Vidyora administrators. Your current account role is <strong>${window.VidyoraUI ? window.VidyoraUI.escapeHtml(user ? user.role : 'student') : 'student'}</strong>.</p>
                <a href="dashboard.html" class="btn btn-primary">Return to My Learning</a>
              </div>
            </div>
          </section>
        `;
      }
      return false;
    }

    return true;
  }

  async function requireAuthForAction(intendedUrl) {
    await window.VidyoraAuth.ready();
    if (window.VidyoraAuth.isAuthenticated()) {
      return true;
    }
    window.location.href = buildLoginRedirectUrl(intendedUrl || window.location.href);
    return false;
  }

  return {
    buildLoginRedirectUrl,
    enforcePageProtection,
    requireAuthForAction
  };
})();
