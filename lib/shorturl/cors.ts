/**
 * Same-origin CORS policy for the short URL creation API.
 *
 * Browsers from other websites are rejected (so third-party pages cannot make visitors'
 * browsers create short links on your quota). Requests without an Origin header
 * (curl, server-to-server MyUrls clients) are not browser cross-site requests and pass through;
 * those are covered by the daily quota and the per-IP limiter instead.
 */

export interface CorsDecision {
  allowed: boolean;
  headers: Record<string, string>;
}

export function getRequestOrigin(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host') || url.host;
  const proto = request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '');
  return `${proto}://${host}`;
}

export function evaluateCors(request: Request, extraAllowedOrigins: string[] = []): CorsDecision {
  const origin = request.headers.get('origin');

  // Non-browser client (or same-origin GET without Origin): nothing to negotiate
  if (!origin) {
    return { allowed: true, headers: {} };
  }

  const normalized = origin.replace(/\/+$/, '');
  const allowedSet = new Set([getRequestOrigin(request), ...extraAllowedOrigins]);

  if (!allowedSet.has(normalized)) {
    return { allowed: false, headers: { Vary: 'Origin' } };
  }

  return {
    allowed: true,
    headers: {
      'Access-Control-Allow-Origin': normalized,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin',
    },
  };
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}
