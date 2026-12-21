/**
 * Extracts a likely OTP / verification code (4 to 8 digits, optionally hyphenated)
 * while ignoring common noise such as calendar years.
 */
export function extractOtp(text: string | undefined | null): string | null {
  if (!text) return null;

  // High-confidence contextual match first (e.g. "code is 482910", "OTP: 123-456")
  const contextual = text.match(
    /(?:code|otp|pin|passcode|token|verify|verification|security)[^0-9]{0,20}\b(\d{3}-\d{3}|\d{4,8})\b/i
  );
  if (contextual?.[1]) {
    return contextual[1].replace(/-/g, '');
  }

  // Secondary match for hyphenated 6-digit codes
  const hyphenated = text.match(/\b(\d{3}-\d{3})\b/);
  if (hyphenated?.[1]) {
    return hyphenated[1].replace(/-/g, '');
  }

  // Fallback: standalone 4-8 digit tokens, preferring 6-digit codes over years
  const matches = text.match(/\b\d{4,8}\b/g);
  if (!matches) return null;

  const filtered = matches.filter((m) => {
    if (m.length === 4) {
      const n = Number(m);
      if (n >= 1990 && n <= 2035) return false;
    }
    return true;
  });

  if (filtered.length === 0) return null;
  const sixDigit = filtered.find((m) => m.length === 6);
  return sixDigit ?? filtered[0];
}

/**
 * Extracts safe http/https links from plain text for quick verification link access.
 */
export function extractLinks(text: string | undefined | null): string[] {
  if (!text) return [];
  const raw = text.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi) ?? [];
  const cleaned = new Set<string>();
  for (const url of raw) {
    const trimmed = url.replace(/[.,;:!?)]+$/, '');
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        cleaned.add(parsed.toString());
      }
    } catch {
      // Ignore malformed URLs
    }
  }
  return Array.from(cleaned).slice(0, 6);
}

/**
 * Formats an ISO timestamp into a compact, readable time or date string.
 */
export function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;

  const now = new Date();
  const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.max(1, Math.floor(diffSec / 60))}m ago`;

  const sameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (sameDay) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export { copyToClipboard } from './device';

/**
 * Validates that a string is a valid HTTP(S) URL for SMS backend linking.
 */
export function isValidHttpUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Sanitizes a user-typed local-part email prefix.
 */
export function sanitizePrefix(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/\.{2,}/g, '.')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 24);
}
