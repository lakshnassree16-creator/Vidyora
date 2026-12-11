/**
 * Vidyora Frontend Environment Configuration
 * Determines API Base URL and optional public Supabase client config dynamically
 * across local development and Vercel production deployments.
 *
 * SECURITY: Only public/publishable Supabase URL & Anon Key may appear on the frontend.
 * Never place SUPABASE_SERVICE_ROLE_KEY or database passwords in frontend files.
 */
(function initVidyoraConfig() {
  const apiMeta = document.querySelector('meta[name="vidyora-api-base"]');
  const apiMetaUrl = apiMeta && apiMeta.content ? apiMeta.content.trim() : '';

  const sbUrlMeta = document.querySelector('meta[name="vidyora-supabase-url"]');
  const sbAnonMeta = document.querySelector('meta[name="vidyora-supabase-anon-key"]');

  const isLocalHost =
    window.location.protocol === 'file:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  let apiBase = '/api';

  if (window.VIDYORA_API_URL) {
    apiBase = window.VIDYORA_API_URL;
  } else if (apiMetaUrl) {
    apiBase = apiMetaUrl;
  } else if (isLocalHost) {
    apiBase = `${window.location.protocol === 'https:' ? 'https:' : 'http:'}//${window.location.hostname || 'localhost'}:5000/api`;
  }

  window.VIDYORA_CONFIG = {
    API_BASE_URL: apiBase.replace(/\/+$/, ''),
    SUPABASE_URL: (
      window.VIDYORA_SUPABASE_URL ||
      (sbUrlMeta && sbUrlMeta.content ? sbUrlMeta.content.trim() : '')
    ),
    SUPABASE_ANON_KEY: (
      window.VIDYORA_SUPABASE_ANON_KEY ||
      (sbAnonMeta && sbAnonMeta.content ? sbAnonMeta.content.trim() : '')
    ),
    APP_NAME: 'Vidyora',
    TAGLINE: 'Learn without limits. Grow with knowledge.'
  };
})();
