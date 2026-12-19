/**
 * SSRF & URL validation utilities for /api/sub and /api/short
 */

export interface UrlValidationResult {
  valid: boolean;
  url?: URL;
  error?: string;
}

/**
 * Check if a hostname points to loopback, link-local, or RFC1918 private network addresses
 */
export function isPrivateOrReservedHostname(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');

  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '::'
  ) {
    return true;
  }

  // IPv6 private / loopback / link-local prefixes
  if (lower.includes(':')) {
    if (
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower.startsWith('fe80:') ||
      lower.startsWith('::ffff:127.') ||
      lower.startsWith('::ffff:10.') ||
      lower.startsWith('::ffff:192.168.')
    ) {
      return true;
    }
  }

  // IPv4 numeric check
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) || // Cloud metadata / link-local (169.254.169.254)
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) // CGNAT
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Validate an external subscription URL (must be public HTTP/HTTPS, non-private IP)
 */
export function validateExternalHttpUrl(rawUrl: string): UrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'URL cannot be empty' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid URL format' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only HTTP and HTTPS URLs are allowed' };
  }

  if (!parsed.hostname) {
    return { valid: false, error: 'URL must contain a valid hostname' };
  }

  if (isPrivateOrReservedHostname(parsed.hostname)) {
    return { valid: false, error: 'Private, loopback, or internal network URLs are not allowed' };
  }

  return { valid: true, url: parsed };
}

/**
 * Decode a MyUrls `longUrl` field, which may be either a plain http(s):// URL
 * or a standard/URL-safe Base64 encoded http(s):// URL (as sent by sub-web / sub-web-modify).
 */
export function decodeMyUrlsLongUrl(rawLongUrl: string): string {
  const trimmed = rawLongUrl.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  // Normalize URL-safe base64 and padding
  try {
    const normalized = trimmed.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    const decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes).trim();
    if (/^https?:\/\//i.test(decoded)) {
      return decoded;
    }
  } catch {
    // Fall through and return trimmed original so validation reports clean error
  }

  return trimmed;
}
