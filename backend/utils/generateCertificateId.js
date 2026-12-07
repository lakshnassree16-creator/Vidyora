const crypto = require('crypto');

/**
 * Generate a unique, human-readable Vidyora certificate identifier.
 * Format: VID-YYYY-XXXXXX (e.g., VID-2026-A7K9P2)
 */
function generateCertificateId() {
  const year = new Date().getFullYear();
  const randomPart = crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 8);
  return `VID-${year}-${randomPart}`;
}

module.exports = {
  generateCertificateId
};
