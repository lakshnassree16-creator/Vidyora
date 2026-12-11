const express = require('express');
const authController = require('../controllers/authController');
const { requireAuth } = require('../middleware/authMiddleware');
const { validateBody } = require('../middleware/validateRequest');
const { sensitiveEndpointLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

function validateProfileUpdatePayload(body) {
  const errors = [];
  if (body.full_name !== undefined) {
    const clean = typeof body.full_name === 'string' ? body.full_name.trim() : '';
    if (clean.length < 3 || clean.length > 80) {
      errors.push('Full name must be between 3 and 80 characters.');
    }
  }
  if (body.bio !== undefined && body.bio !== null && typeof body.bio !== 'string') {
    errors.push('Bio must be a text string.');
  }
  if (body.bio && body.bio.length > 500) {
    errors.push('Bio cannot exceed 500 characters.');
  }
  return errors;
}

// Public client configuration (URL + publishable anon key only)
router.get('/config', authController.getPublicAuthConfig);

// Session verification endpoint (rate-limited)
router.post('/verify-session', sensitiveEndpointLimiter, authController.verifySession);

// Protected authenticated user endpoints
router.get('/me', requireAuth, authController.getCurrentUser);
router.get('/profile', requireAuth, authController.getProfile);
router.put(
  '/profile',
  requireAuth,
  validateBody(validateProfileUpdatePayload),
  authController.updateProfile
);
router.post('/enroll', requireAuth, authController.enrollInCourse);

module.exports = router;
