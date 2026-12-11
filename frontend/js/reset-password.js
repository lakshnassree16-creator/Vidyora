/**
 * Vidyora Password Reset Logic (reset-password.html)
 * Restores Supabase recovery session from email link and updates user password securely.
 */
document.addEventListener('DOMContentLoaded', async () => {
  VidyoraUI.bindPasswordToggles();

  const form = document.getElementById('reset-password-form');
  const passInput = document.getElementById('reset-new-password');
  const confirmInput = document.getElementById('reset-confirm-password');
  const submitBtn = document.getElementById('reset-submit-btn');
  const alertBox = document.getElementById('reset-alert');
  const errPass = document.getElementById('err-reset-password');
  const errConfirm = document.getElementById('err-reset-confirm');

  function showAlert(message, variant = 'error') {
    alertBox.className = `auth-alert visible auth-alert-${variant}`;
    alertBox.textContent = message;
  }

  VidyoraUI.bindPasswordStrengthMeter(passInput, {
    bars: ['reset-str-1', 'reset-str-2', 'reset-str-3', 'reset-str-4'],
    labelId: 'reset-str-label',
    rulesListId: 'reset-rules-list'
  });

  // Check for error parameters in hash/query (e.g., expired or invalid Supabase recovery link)
  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const queryParams = new URLSearchParams(window.location.search);
  const linkError = hashParams.get('error_description') || queryParams.get('error_description');

  if (linkError) {
    showAlert(`Reset link invalid or expired: ${linkError}. Please request a new password reset link.`);
    form.querySelectorAll('input, button[type="submit"]').forEach((el) => (el.disabled = true));
    return;
  }

  let hasRecoverySession = false;

  try {
    const client = await window.VidyoraSupabase.getClient();

    // Handle PKCE code exchange if Supabase sends ?code=...
    const code = queryParams.get('code');
    if (code) {
      const { error } = await client.auth.exchangeCodeForSession(code);
      if (error) {
        showAlert('This password reset link is invalid or has expired. Please request a new link.');
        form.querySelectorAll('input, button[type="submit"]').forEach((el) => (el.disabled = true));
        return;
      }
      hasRecoverySession = true;
    }

    const { data } = await client.auth.getSession();
    if (data && data.session) {
      hasRecoverySession = true;
    }

    client.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || (session && session.access_token)) {
        hasRecoverySession = true;
        alertBox.className = 'auth-alert';
        form.querySelectorAll('input, button[type="submit"]').forEach((el) => (el.disabled = false));
      }
    });

    if (!hasRecoverySession) {
      showAlert(
        'No active password recovery session found. Please open the reset link directly from your email, or request a new link below.',
        'info'
      );
    }
  } catch (err) {
    showAlert(err.message || 'Unable to verify recovery session.');
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errPass.textContent = '';
    errConfirm.textContent = '';
    passInput.classList.remove('is-invalid');
    confirmInput.classList.remove('is-invalid');
    alertBox.className = 'auth-alert';

    const newPassword = passInput.value;
    const confirmPassword = confirmInput.value;

    const strength = VidyoraUI.evaluatePasswordStrength(newPassword);
    let hasError = false;

    if (!strength.isStrong) {
      errPass.textContent = 'Password must be 8+ chars with uppercase, lowercase, number, and special character.';
      passInput.classList.add('is-invalid');
      hasError = true;
    }

    if (confirmPassword !== newPassword) {
      errConfirm.textContent = 'Passwords do not match.';
      confirmInput.classList.add('is-invalid');
      hasError = true;
    }

    if (hasError) return;

    submitBtn.disabled = true;
    submitBtn.textContent = 'Updating Password...';

    try {
      await VidyoraAuth.updatePassword(newPassword);
      showAlert('Password updated successfully! Redirecting you to login...', 'success');
      VidyoraUI.showToast('Your password has been updated.');
      await VidyoraAuth.logout({ skipConfirm: true, redirectTo: null });
      setTimeout(() => {
        window.location.href = 'login.html';
      }, 1500);
    } catch (err) {
      const msg = (err && err.message ? err.message : '').toLowerCase();
      if (msg.includes('session') || msg.includes('expired') || msg.includes('jwt')) {
        showAlert('Your recovery link has expired or is invalid. Please request a new password reset link.');
      } else {
        showAlert(err.message || 'Could not update password. Please try again.');
      }
      submitBtn.disabled = false;
      submitBtn.textContent = 'Update Password';
    }
  });
});
