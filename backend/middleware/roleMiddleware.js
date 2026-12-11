const { sendError } = require('../utils/apiResponse');

/**
 * Role-Based Access Control (RBAC) Middleware
 * SECURITY: Always evaluates req.user.role loaded from PostgreSQL after
 * server-side JWT verification — never from request headers or bodies.
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 401, 'Authentication required', 'UNAUTHORIZED');
    }

    if (!allowedRoles.includes(req.user.role)) {
      return sendError(
        res,
        403,
        'You do not have permission to perform this action.',
        'FORBIDDEN'
      );
    }

    return next();
  };
}

const requireAdmin = requireRole('admin');

/**
 * Ensures the authenticated student can access only their own learnerId route
 * (or an admin can inspect records).
 */
function requireSelfOrAdmin(paramName = 'learnerId') {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, 401, 'Authentication required', 'UNAUTHORIZED');
    }

    const targetId = Number(req.params[paramName]);
    if (req.user.role !== 'admin' && req.user.id !== targetId) {
      return sendError(
        res,
        403,
        'Access denied: you may only view your own learning records.',
        'FORBIDDEN'
      );
    }

    return next();
  };
}

module.exports = {
  requireRole,
  requireAdmin,
  requireSelfOrAdmin
};
