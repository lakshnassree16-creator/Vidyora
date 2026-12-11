/**
 * Vidyora Student Login Logic (login.html)
 */
document.addEventListener('DOMContentLoaded', async () => {
  VidyoraUI.bindPasswordToggles();

  const params = new URLSearchParams(window.location.search);
  const rawRedirect = params.get('redirect');
  const verifiedParam = params.get('verified');
  const expiredParam = params.get('expired');

  function getSafeRedirectUrl() {
    if (!rawRedirect) return 'dashboard.html';
    try {
      const target = new URL(rawRedirect, window.location.origin);
      if (target.origin === window.location.origin) {
        return target.href;
      }
    } catch {
      // Ignore malformed redirect URLs
    }
    return 'dashboard.html';
  }

  await VidyoraAuth.ready();
  if (VidyoraAuth.isAuthenticated()) {
    window.location.replace(getSafeRedirectUrl());
    return;
  }

  const form = document.getElementById('login-form');
  const emailInput = document.getElementById('login-email');
  const passwordInput = document.getElementById('login-password');
  const rememberInput = document.getElementById('login-remember');
  const submitBtn = document.getElementById('login-submit-btn');
  const alertBox = document.getElementById('login-alert');
  const resendBox = document.getElementById('resend-verification-box');
  const resendBtn = document.getElementById('resend-verification-btn');

  function showAlert(message, variant = 'error') {
    alertBox.className = `auth-alert visible auth-alert-${variant}`;
    alertBox.textContent = message;
  }

  if (verifiedParam === '1') {
    showAlert('Email verified successfully! You may now sign in to your Vidyora account.', 'success');
  } else if (expiredParam === '1') {
    showAlert('Your session expired for security reasons. Please sign in again.', 'info');
  } else if (rawRedirect) {
    showAlert('Please sign in to access your course classroom, assessment, or dashboard.', 'info');
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    document.getElementById('err-login-email').textContent = '';
    document.getElementById('err-login-password').textContent = '';
    emailInput.classList.remove('is-invalid');
    passwordInput.classList.remove('is-invalid');
    resendBox.style.display = 'none';
    alertBox.className = 'auth-alert';

    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;
    const rememberMe = Boolean(rememberInput && rememberInput.checked);

    let hasError = false;
    if (!VidyoraUI.isValidEmail(email)) {
      document.getElementById('err-login-email').textContent = 'Please enter a valid email address.';
      emailInput.classList.add('is-invalid');
      hasError = true;
    }
    if (!password) {
      document.getElementById('err-login-password').textContent = 'Please enter your password.';
      passwordInput.classList.add('is-invalid');
      hasError = true;
    }
    if (hasError) return;

    submitBtn.disabled = true;
    submitBtn.textContent = 'Signing In...';

    try {
      await VidyoraAuth.login({ email, password, rememberMe });
      VidyoraUI.showToast('Signed in successfully!');
      window.location.href = getSafeRedirectUrl();
    } catch (err) {
      const msg = (err && err.message ? err.message : '').toLowerCase();
      if (msg.includes('email not confirmed') || msg.includes('unverified')) {
        showAlert('Your email address has not been verified yet. Please verify your email before logging in.');
        resendBox.style.display = 'block';
      } else if (msg.includes('rate limit') || err.status === 429) {
        showAlert('Too many login attempts. Please wait a moment and try again.');
      } else if (msg.includes('invalid login credentials') || msg.includes('invalid')) {
        // Generic message prevents account enumeration
        showAlert('Invalid email or password. Please check your credentials and try again.');
      } else if (msg.includes('network') || msg.includes('fetch')) {
        showAlert('Network error: unable to connect to the authentication server.');
      } else {
        showAlert(err.message || 'Unable to sign in right now. Please try again.');
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Sign In';
    }
  });

  if (resendBtn) {
    resendBtn.addEventListener('click', async () => {
      const email = emailInput.value.trim().toLowerCase();
      if (!VidyoraUI.isValidEmail(email)) {
        showAlert('Enter your registered email above to resend the verification link.');
        return;
      }
      resendBtn.disabled = true;
      resendBtn.textContent = 'Sending...';
      try {
        await VidyoraAuth.resendVerification(email);
        showAlert('Verification email resent! Please check your inbox and spam folder.', 'success');
      } catch (err) {
        showAlert(err.message || 'Could not resend verification email.');
      } finally {
        resendBtn.disabled = false;
        resendBtn.textContent = 'Resend Verification Email';
      }
    });
  }
});
