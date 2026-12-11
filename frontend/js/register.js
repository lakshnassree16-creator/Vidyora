/**
 * Vidyora Student Registration Logic (register.html)
 */
document.addEventListener('DOMContentLoaded', async () => {
  await VidyoraAuth.ready();
  if (VidyoraAuth.isAuthenticated()) {
    window.location.replace('dashboard.html');
    return;
  }

  VidyoraUI.bindPasswordToggles();

  const form = document.getElementById('register-form');
  const nameInput = document.getElementById('reg-full-name');
  const emailInput = document.getElementById('reg-email');
  const passwordInput = document.getElementById('reg-password');
  const confirmInput = document.getElementById('reg-confirm-password');
  const termsInput = document.getElementById('reg-terms');
  const submitBtn = document.getElementById('register-submit-btn');
  const alertBox = document.getElementById('register-alert');

  function showAlert(message, variant = 'error') {
    alertBox.className = `auth-alert visible auth-alert-${variant}`;
    alertBox.textContent = message;
  }

  function clearErrors() {
    ['err-full-name', 'err-email', 'err-password', 'err-confirm-password', 'err-terms'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = '';
    });
    [nameInput, emailInput, passwordInput, confirmInput].forEach((inp) => {
      if (inp) inp.classList.remove('is-invalid');
    });
  }

  function setFieldError(inputEl, errId, msg) {
    const errEl = document.getElementById(errId);
    if (errEl) errEl.textContent = msg;
    if (inputEl) inputEl.classList.add('is-invalid');
  }

  VidyoraUI.bindPasswordStrengthMeter(passwordInput, {
    bars: ['str-bar-1', 'str-bar-2', 'str-bar-3', 'str-bar-4'],
    labelId: 'str-label',
    rulesListId: 'password-rules-list'
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();
    alertBox.className = 'auth-alert';

    const fullName = nameInput.value.trim().replace(/\s+/g, ' ');
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;
    const confirmPassword = confirmInput.value;
    const termsAccepted = termsInput.checked;

    let hasError = false;

    if (fullName.length < 3 || fullName.length > 80) {
      setFieldError(nameInput, 'err-full-name', 'Full name must be between 3 and 80 characters.');
      hasError = true;
    }

    if (!VidyoraUI.isValidEmail(email)) {
      setFieldError(emailInput, 'err-email', 'Please enter a valid email address.');
      hasError = true;
    }

    const strength = VidyoraUI.evaluatePasswordStrength(password);
    if (!strength.isStrong) {
      setFieldError(
        passwordInput,
        'err-password',
        'Password must be 8+ chars with uppercase, lowercase, number, and special character.'
      );
      hasError = true;
    }

    if (confirmPassword !== password) {
      setFieldError(confirmInput, 'err-confirm-password', 'Passwords do not match.');
      hasError = true;
    }

    if (!termsAccepted) {
      setFieldError(null, 'err-terms', 'You must accept the Terms of Use and Privacy Policy.');
      hasError = true;
    }

    if (hasError) return;

    submitBtn.disabled = true;
    submitBtn.textContent = 'Creating Account...';

    try {
      const data = await VidyoraAuth.register({ fullName, email, password });
      if (data && data.session) {
        showAlert('Account created successfully! Redirecting to your learning dashboard...', 'success');
        setTimeout(() => {
          window.location.href = 'dashboard.html';
        }, 900);
      } else {
        showAlert(
          'Registration successful! Please check your email inbox and click the verification link before logging in.',
          'success'
        );
        form.reset();
        VidyoraUI.bindPasswordStrengthMeter(passwordInput, {
          bars: ['str-bar-1', 'str-bar-2', 'str-bar-3', 'str-bar-4'],
          labelId: 'str-label',
          rulesListId: 'password-rules-list'
        });
      }
    } catch (err) {
      const msg = (err && err.message ? err.message : '').toLowerCase();
      if (msg.includes('already registered') || msg.includes('already exists') || err.code === 'USER_ALREADY_EXISTS') {
        showAlert('An account with this email already exists. Please sign in or reset your password.');
      } else if (msg.includes('rate limit') || err.status === 429) {
        showAlert('Too many registration attempts. Please wait a few minutes and try again.');
      } else if (msg.includes('network') || msg.includes('fetch')) {
        showAlert('Unable to reach the authentication service. Please check your connection and try again.');
      } else {
        showAlert(err.message || 'Registration failed. Please check your details and try again.');
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create Account';
    }
  });
});
