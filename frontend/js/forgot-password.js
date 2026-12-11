/**
 * Vidyora Forgot Password Logic (forgot-password.html)
 */
document.addEventListener('DOMContentLoaded', async () => {
  await VidyoraAuth.ready();

  const form = document.getElementById('forgot-password-form');
  const emailInput = document.getElementById('forgot-email');
  const errEl = document.getElementById('err-forgot-email');
  const submitBtn = document.getElementById('forgot-submit-btn');
  const alertBox = document.getElementById('forgot-alert');

  function showAlert(message, variant = 'info') {
    alertBox.className = `auth-alert visible auth-alert-${variant}`;
    alertBox.textContent = message;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.textContent = '';
    emailInput.classList.remove('is-invalid');
    alertBox.className = 'auth-alert';

    const email = emailInput.value.trim().toLowerCase();
    if (!VidyoraUI.isValidEmail(email)) {
      errEl.textContent = 'Please enter a valid email address.';
      emailInput.classList.add('is-invalid');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending Reset Link...';

    try {
      await VidyoraAuth.sendPasswordReset(email);
      // Generic confirmation prevents account enumeration
      showAlert(
        'If an account exists for that email address, a password reset link has been sent. Please check your inbox.',
        'success'
      );
      form.reset();
    } catch (err) {
      const msg = (err && err.message ? err.message : '').toLowerCase();
      if (msg.includes('rate limit') || err.status === 429) {
        showAlert('Too many reset requests. Please wait a few minutes before trying again.', 'error');
      } else if (msg.includes('not configured')) {
        showAlert(err.message, 'error');
      } else {
        // Maintain generic confirmation to prevent account enumeration
        showAlert(
          'If an account exists for that email address, a password reset link has been sent. Please check your inbox.',
          'success'
        );
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Send Reset Link';
    }
  });
});
