const STORAGE_API_BASE_URL = 'ods.apiBaseUrl.v1';
// Pre-rename keys, read as fallbacks so saved backend URLs survive the rebrand.
const LEGACY_API_BASE_URL = 'verifybox.apiBaseUrl.v1';
const LEGACY_SMS_URL = 'verifybox.smsBackendUrl.v1';

/**
 * Normalizes a user-provided Cloudflare Worker base URL (removes trailing slash).
 */
export function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  // Allow users who previously pasted a direct ".../sms" endpoint
  return trimmed.replace(/\/sms$/i, '');
}

export function getSavedApiBaseUrl(): string {
  try {
    const current = localStorage.getItem(STORAGE_API_BASE_URL);
    if (current !== null) return normalizeBaseUrl(current);
    const legacy =
      localStorage.getItem(LEGACY_API_BASE_URL) ?? localStorage.getItem(LEGACY_SMS_URL);
    if (legacy) return normalizeBaseUrl(legacy);
    return '';
  } catch {
    return '';
  }
}

export function saveApiBaseUrl(rawUrl: string): string {
  const normalized = normalizeBaseUrl(rawUrl);
  try {
    if (normalized) {
      localStorage.setItem(STORAGE_API_BASE_URL, normalized);
    } else {
      localStorage.removeItem(STORAGE_API_BASE_URL);
    }
    localStorage.removeItem(LEGACY_API_BASE_URL);
    localStorage.removeItem(LEGACY_SMS_URL);
  } catch {
    // Ignore storage quota errors
  }
  return normalized;
}

export function getApiEndpoints(customBaseUrl?: string) {
  const base = normalizeBaseUrl(customBaseUrl ?? getSavedApiBaseUrl());
  if (base) {
    return {
      isExternal: true,
      baseUrl: base,
      health: `${base}/`,
      mailBase: `${base}/mail`,
      numbers: `${base}/numbers`,
      sms: `${base}/sms`,
    };
  }
  return {
    isExternal: false,
    baseUrl: '',
    health: '/api/health',
    mailBase: '/api/mail',
    numbers: '/api/numbers',
    sms: '/api/sms',
  };
}
