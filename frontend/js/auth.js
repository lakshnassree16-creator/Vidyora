/**
 * Vidyora Central Authentication & Session Manager
 * Powered by Supabase Auth + Express Backend Token Verification (/api/auth/me).
 *
 * SECURITY:
 * - Never stores passwords in localStorage or anywhere on the client.
 * - Uses official Supabase session persistence & automatic refresh token rotation.
 * - Syncs verified user identity & role from Express backend (never trusts client claims).
 */
window.VidyoraAuth = (() => {
  const DISPLAY_CACHE_KEY = 'vidyora_user_display';
  const LEGACY_LEARNER_KEY = 'vidyora_learner';

  let currentSession = null;
  let currentUser = null;
  let initPromise = null;
  let configError = null;
  const listeners = new Set();

  function notifyListeners() {
    renderNavbarAuthState();
    listeners.forEach((cb) => {
      try {
        cb({ session: currentSession, user: currentUser });
      } catch {
        // Ignore subscriber errors
      }
    });
  }

  function clearClientCache() {
    currentSession = null;
    currentUser = null;
    window.localStorage.removeItem(DISPLAY_CACHE_KEY);
    window.localStorage.removeItem(LEGACY_LEARNER_KEY);
    window.sessionStorage.removeItem(DISPLAY_CACHE_KEY);
  }

  function cacheDisplaySummary(user) {
    if (!user) return;
    // Only non-sensitive display fields for instant UI greeting; never tokens or passwords
    const safeSummary = {
      id: user.id,
      full_name: user.full_name,
      role: user.role
    };
    window.sessionStorage.setItem(DISPLAY_CACHE_KEY, JSON.stringify(safeSummary));
  }

  async function fetchVerifiedBackendUser(accessToken) {
    if (!accessToken) return null;
    const baseUrl = (window.VIDYORA_CONFIG && window.VIDYORA_CONFIG.API_BASE_URL) || '/api';
    const res = await fetch(`${baseUrl}/auth/me`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json'
      }
    });
    if (res.status === 401) {
      return null;
    }
    const payload = await res.json();
    if (!res.ok || !payload || payload.success === false) {
      throw new Error((payload && payload.message) || 'Failed to verify user session.');
    }
    return payload.data;
  }

  async function syncSessionWithBackend(session) {
    currentSession = session || null;
    if (!session || !session.access_token) {
      currentUser = null;
      window.sessionStorage.removeItem(DISPLAY_CACHE_KEY);
      window.localStorage.removeItem(LEGACY_LEARNER_KEY);
      return null;
    }

    try {
      const verifiedUser = await fetchVerifiedBackendUser(session.access_token);
      if (!verifiedUser) {
        // Token rejected by backend (expired or revoked) — clear invalid session
        const client = await window.VidyoraSupabase.getClient();
        await client.auth.signOut();
        clearClientCache();
        return null;
      }
      currentUser = verifiedUser;
      cacheDisplaySummary(verifiedUser);
      return verifiedUser;
    } catch {
      // Fallback to Supabase user metadata display only if backend is temporarily unreachable
      const meta = session.user && session.user.user_metadata ? session.user.user_metadata : {};
      currentUser = session.user
        ? {
            id: null,
            auth_user_id: session.user.id,
            email: session.user.email,
            full_name: meta.full_name || (session.user.email ? session.user.email.split('@')[0] : 'Student'),
            role: 'student',
            email_verified: Boolean(session.user.email_confirmed_at)
          }
        : null;
      return currentUser;
    }
  }

  async function init() {
    if (initPromise) return initPromise;

    initPromise = (async () => {
      try {
        const client = await window.VidyoraSupabase.getClient();
        const { data, error } = await client.auth.getSession();
        if (!error && data && data.session) {
          await syncSessionWithBackend(data.session);
        } else {
          clearClientCache();
        }

        client.auth.onAuthStateChange(async (event, session) => {
          if (event === 'SIGNED_OUT') {
            clearClientCache();
            notifyListeners();
            return;
          }
          if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
            await syncSessionWithBackend(session);
            notifyListeners();
          }
        });
      } catch (err) {
        configError = err;
        clearClientCache();
      }
      notifyListeners();
      return { session: currentSession, user: currentUser };
    })();

    return initPromise;
  }

  async function ready() {
    return init();
  }

  async function getAccessToken() {
    await ready();
    try {
      const client = await window.VidyoraSupabase.getClient();
      const { data } = await client.auth.getSession();
      if (data && data.session) {
        currentSession = data.session;
        return data.session.access_token;
      }
    } catch {
      // Fall through
    }
    return currentSession ? currentSession.access_token : null;
  }

  function getCurrentUser() {
    return currentUser;
  }

  function isAuthenticated() {
    return Boolean(currentSession && currentSession.access_token && currentUser);
  }

  function isAdmin() {
    return Boolean(currentUser && currentUser.role === 'admin');
  }

  function getConfigError() {
    return configError;
  }

  function onAuthChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  }

  async function register({ fullName, email, password }) {
    const client = await window.VidyoraSupabase.getClient();
    const redirectUrl = `${window.location.origin}/login.html?verified=1`;
    const { data, error } = await client.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        emailRedirectTo: redirectUrl,
        data: {
          full_name: fullName.trim()
        }
      }
    });
    if (error) throw error;

    // Supabase returns a user with empty identities array when duplicate email is registered with email confirmation on
    if (data && data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      const dupErr = new Error('An account with this email address already exists.');
      dupErr.code = 'USER_ALREADY_EXISTS';
      throw dupErr;
    }

    if (data && data.session) {
      await syncSessionWithBackend(data.session);
      notifyListeners();
    }

    return data;
  }

  async function login({ email, password, rememberMe = true }) {
    window.VidyoraSupabase.setRememberMe(rememberMe);
    const client = await window.VidyoraSupabase.getClient();
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password
    });
    if (error) throw error;

    await syncSessionWithBackend(data.session);
    notifyListeners();
    return { session: data.session, user: currentUser };
  }

  async function resendVerification(email) {
    const client = await window.VidyoraSupabase.getClient();
    const { error } = await client.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
      options: {
        emailRedirectTo: `${window.location.origin}/login.html?verified=1`
      }
    });
    if (error) throw error;
  }

  async function sendPasswordReset(email) {
    const client = await window.VidyoraSupabase.getClient();
    const redirectTo = `${window.location.origin}/reset-password.html`;
    const { error } = await client.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo
    });
    if (error) throw error;
  }

  async function updatePassword(newPassword) {
    const client = await window.VidyoraSupabase.getClient();
    const { data, error } = await client.auth.updateUser({
      password: newPassword
    });
    if (error) throw error;
    return data;
  }

  async function refreshProfile() {
    const token = await getAccessToken();
    if (!token) return null;
    const verified = await fetchVerifiedBackendUser(token);
    if (verified) {
      currentUser = verified;
      cacheDisplaySummary(verified);
      notifyListeners();
    }
    return currentUser;
  }

  async function logout(options = {}) {
    const { skipConfirm = false, redirectTo = 'index.html' } = options;
    if (!skipConfirm) {
      const confirmed = window.confirm('Are you sure you want to log out of Vidyora?');
      if (!confirmed) return false;
    }

    try {
      const client = await window.VidyoraSupabase.getClient();
      await client.auth.signOut();
    } catch {
      // Proceed to clear client state even if offline
    }

    clearClientCache();
    notifyListeners();
    if (redirectTo) {
      window.location.href = redirectTo;
    }
    return true;
  }

  function escapeStr(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function getInitials(name) {
    const parts = String(name || 'V').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function renderNavbarAuthState() {
    const navLinksEl = document.getElementById('nav-links');
    const navActionsEl = document.querySelector('.nav-actions');
    if (!navLinksEl || !navActionsEl) return;

    const activePage = document.body.dataset.page || '';
    const authenticated = isAuthenticated();
    const user = currentUser;

    // 1. Update primary navigation links dynamically based on auth state
    if (authenticated) {
      navLinksEl.innerHTML = `
        <li><a href="index.html" class="${activePage === 'home' ? 'active' : ''}">Home</a></li>
        <li><a href="courses.html" class="${activePage === 'courses' || activePage === 'course-details' ? 'active' : ''}">Courses</a></li>
        <li><a href="dashboard.html" class="${activePage === 'dashboard' ? 'active' : ''}">My Learning</a></li>
        <li><a href="dashboard.html#certificates" class="${activePage === 'certificate' ? 'active' : ''}">My Certificates</a></li>
        <li class="mobile-only-nav-item"><a href="profile.html" class="${activePage === 'profile' ? 'active' : ''}">My Profile</a></li>
        ${isAdmin() ? `<li class="mobile-only-nav-item"><a href="admin.html" class="${activePage === 'admin' ? 'active' : ''}">Admin Portal</a></li>` : ''}
        <li class="mobile-only-nav-item"><button type="button" class="dropdown-item danger" id="mobile-logout-btn">Logout</button></li>
      `;
    } else {
      navLinksEl.innerHTML = `
        <li><a href="index.html" class="${activePage === 'home' ? 'active' : ''}">Home</a></li>
        <li><a href="courses.html" class="${activePage === 'courses' || activePage === 'course-details' ? 'active' : ''}">Courses</a></li>
        <li><a href="about.html" class="${activePage === 'about' ? 'active' : ''}">About</a></li>
        <li><a href="contact.html" class="${activePage === 'contact' ? 'active' : ''}">Contact</a></li>
        <li class="mobile-only-nav-item"><a href="login.html" class="${activePage === 'login' ? 'active' : ''}">Login</a></li>
        <li class="mobile-only-nav-item"><a href="register.html" class="${activePage === 'register' ? 'active' : ''}">Register</a></li>
      `;
    }

    // 2. Remove legacy Task 3 learner-pill button if present
    const legacyPill = document.getElementById('learner-pill-btn');
    if (legacyPill) legacyPill.remove();

    // 3. Inject or update auth action slot inside .nav-actions
    let authSlot = document.getElementById('nav-auth-slot');
    if (!authSlot) {
      authSlot = document.createElement('div');
      authSlot.id = 'nav-auth-slot';
      authSlot.className = 'auth-nav-actions';
      const themeBtn = document.getElementById('theme-toggle-btn');
      if (themeBtn) {
        navActionsEl.insertBefore(authSlot, themeBtn);
      } else {
        navActionsEl.prepend(authSlot);
      }
    }

    if (authenticated && user) {
      const firstName = escapeStr((user.full_name || 'Student').split(' ')[0]);
      const fullName = escapeStr(user.full_name || 'Student');
      const email = escapeStr(user.email || '');
      const avatarHtml = user.avatar_url
        ? `<img src="${escapeStr(user.avatar_url)}" alt="${fullName}" />`
        : escapeStr(getInitials(user.full_name));

      authSlot.innerHTML = `
        <div class="profile-menu-wrapper" id="profile-menu-wrapper">
          <button type="button" class="profile-trigger" id="profile-menu-trigger" aria-haspopup="true" aria-expanded="false">
            <span class="profile-avatar-circle">${avatarHtml}</span>
            <span class="profile-name-label">${firstName}</span>
            <span aria-hidden="true" style="font-size:0.7rem;">▾</span>
          </button>
          <div class="profile-dropdown" id="profile-dropdown" role="menu">
            <div class="profile-dropdown-header">
              <strong>${fullName}</strong>
              <small>${email}</small>
            </div>
            <a href="profile.html" class="dropdown-item" role="menuitem">👤 My Profile</a>
            <a href="dashboard.html" class="dropdown-item" role="menuitem">📚 My Learning</a>
            <a href="dashboard.html#certificates" class="dropdown-item" role="menuitem">🏆 My Certificates</a>
            ${isAdmin() ? '<a href="admin.html" class="dropdown-item" role="menuitem">⚙️ Admin Portal</a>' : ''}
            <button type="button" class="dropdown-item danger" id="nav-logout-btn" role="menuitem">🚪 Logout</button>
          </div>
        </div>
      `;

      const trigger = document.getElementById('profile-menu-trigger');
      const dropdown = document.getElementById('profile-dropdown');
      const wrapper = document.getElementById('profile-menu-wrapper');

      if (trigger && dropdown && wrapper) {
        trigger.addEventListener('click', (e) => {
          e.stopPropagation();
          const isOpen = dropdown.classList.toggle('open');
          trigger.setAttribute('aria-expanded', String(isOpen));
        });

        document.addEventListener('click', (e) => {
          if (!wrapper.contains(e.target)) {
            dropdown.classList.remove('open');
            trigger.setAttribute('aria-expanded', 'false');
          }
        });
      }

      const navLogoutBtn = document.getElementById('nav-logout-btn');
      if (navLogoutBtn) {
        navLogoutBtn.addEventListener('click', () => logout({ redirectTo: 'index.html' }));
      }
      const mobileLogoutBtn = document.getElementById('mobile-logout-btn');
      if (mobileLogoutBtn) {
        mobileLogoutBtn.addEventListener('click', () => logout({ redirectTo: 'index.html' }));
      }
    } else {
      authSlot.innerHTML = `
        <a href="login.html" class="btn btn-outline btn-sm auth-guest-desktop">Login</a>
        <a href="register.html" class="btn btn-primary btn-sm auth-guest-desktop">Register</a>
      `;
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    renderNavbarAuthState();
    init();
  });

  return {
    init,
    ready,
    getAccessToken,
    getCurrentUser,
    isAuthenticated,
    isAdmin,
    getConfigError,
    onAuthChange,
    register,
    login,
    resendVerification,
    sendPasswordReset,
    updatePassword,
    refreshProfile,
    logout,
    renderNavbarAuthState
  };
})();
