/**
 * Vidyora Frontend Environment Configuration
 * Determines API Base URL dynamically without requiring code changes across environments:
 * 1. Explicit window.VIDYORA_API_URL (if injected by hosting/runtime script)
 * 2. <meta name="vidyora-api-base" content="https://your-backend.onrender.com/api">
 * 3. Local development hostname detection (localhost / 127.0.0.1 / file:// -> port 5000)
 * 4. Same-origin /api proxy fallback (works seamlessly with Vercel rewrites to Render)
 */
(function initVidyoraConfig() {
  const metaTag = document.querySelector('meta[name="vidyora-api-base"]');
  const metaUrl = metaTag && metaTag.content ? metaTag.content.trim() : '';

  const isLocalHost =
    window.location.protocol === 'file:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  let apiBase = '/api';

  if (window.VIDYORA_API_URL) {
    apiBase = window.VIDYORA_API_URL;
  } else if (metaUrl) {
    apiBase = metaUrl;
  } else if (isLocalHost) {
    apiBase = `${window.location.protocol === 'https:' ? 'https:' : 'http:'}//${window.location.hostname || 'localhost'}:5000/api`;
  }

  window.VIDYORA_CONFIG = {
    API_BASE_URL: apiBase.replace(/\/+$/, ''),
    APP_NAME: 'Vidyora',
    TAGLINE: 'Learn without limits. Grow with knowledge.'
  };
})();
