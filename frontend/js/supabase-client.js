/**
 * Vidyora Supabase Client Initializer
 * Initializes the official Supabase JS SDK using either static config or
 * public server config from GET /api/auth/config (URL + publishable anon key only).
 */
window.VidyoraSupabase = (() => {
  const REMEMBER_PREF_KEY = 'vidyora_remember_me';
  let clientPromise = null;
  let clientInstance = null;

  /**
   * Storage adapter that respects the "Remember me" login preference:
   * - When rememberMe is true (default): persists session via localStorage.
   * - When rememberMe is false: stores session in sessionStorage (cleared on tab/browser close).
   * NOTE: Uses Supabase's official session storage mechanism; never stores passwords.
   */
  const adaptiveStorage = {
    getItem(key) {
      const sVal = window.sessionStorage.getItem(key);
      if (sVal !== null) return sVal;
      return window.localStorage.getItem(key);
    },
    setItem(key, value) {
      const remember = window.localStorage.getItem(REMEMBER_PREF_KEY) !== 'false';
      if (remember) {
        window.localStorage.setItem(key, value);
        window.sessionStorage.removeItem(key);
      } else {
        window.sessionStorage.setItem(key, value);
        window.localStorage.removeItem(key);
      }
    },
    removeItem(key) {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    }
  };

  function setRememberMe(remember) {
    window.localStorage.setItem(REMEMBER_PREF_KEY, remember ? 'true' : 'false');
  }

  async function resolvePublicConfig() {
    const cfg = window.VIDYORA_CONFIG || {};
    if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY) {
      return {
        supabaseUrl: cfg.SUPABASE_URL,
        supabaseAnonKey: cfg.SUPABASE_ANON_KEY
      };
    }

    const baseUrl = cfg.API_BASE_URL || '/api';
    const response = await fetch(`${baseUrl}/auth/config`, {
      headers: { Accept: 'application/json' }
    });
    const payload = await response.json();
    const data = payload && payload.data ? payload.data : {};

    if (!data.supabaseUrl || !data.supabaseAnonKey) {
      throw new Error(
        'Supabase Authentication is not configured yet. Set SUPABASE_URL and SUPABASE_ANON_KEY in backend/.env or frontend config.'
      );
    }

    window.VIDYORA_CONFIG.SUPABASE_URL = data.supabaseUrl;
    window.VIDYORA_CONFIG.SUPABASE_ANON_KEY = data.supabaseAnonKey;

    return {
      supabaseUrl: data.supabaseUrl,
      supabaseAnonKey: data.supabaseAnonKey
    };
  }

  async function getClient() {
    if (clientInstance) return clientInstance;
    if (clientPromise) return clientPromise;

    clientPromise = (async () => {
      if (!window.supabase || typeof window.supabase.createClient !== 'function') {
        throw new Error('Supabase SDK failed to load. Please check your network connection.');
      }

      const { supabaseUrl, supabaseAnonKey } = await resolvePublicConfig();
      clientInstance = window.supabase.createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          storage: adaptiveStorage,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      });
      return clientInstance;
    })().catch((err) => {
      clientPromise = null;
      throw err;
    });

    return clientPromise;
  }

  return {
    getClient,
    setRememberMe
  };
})();
