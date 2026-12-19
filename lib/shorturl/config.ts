/**
 * Runtime configuration for the short URL service.
 *
 * All values are plain-text Worker variables (Cloudflare dashboard: Settings -> Variables and Secrets)
 * or `.env.local` entries during local development. None of them are secrets.
 *
 *   SHORT_URL_ENABLED             "false" | "0" | "off" disables creation AND resolution (kill switch)
 *   SHORT_URL_DAILY_QUOTA         max short links created per UTC day (default 300, 0 = unlimited)
 *   SHORT_URL_IP_LIMIT_PER_MIN    best-effort per-IP creations per minute (default 10, 0 = unlimited)
 *   SHORT_URL_ALLOWED_ORIGINS     extra comma-separated browser origins allowed to call the API
 *                                 (the service's own origin is always allowed)
 */

export interface ShortUrlRuntimeConfig {
  enabled: boolean;
  dailyQuota: number;
  ipLimitPerMinute: number;
  allowedOrigins: string[];
}

export const DEFAULT_DAILY_QUOTA = 300;
export const DEFAULT_IP_LIMIT_PER_MINUTE = 10;

async function readCloudflareEnv(): Promise<Record<string, unknown> | undefined> {
  try {
    const cfModule = await import('@opennextjs/cloudflare');
    const ctx = await cfModule.getCloudflareContext({ async: true });
    return ctx?.env as Record<string, unknown> | undefined;
  } catch {
    return undefined;
  }
}

function pick(name: string, cfEnv?: Record<string, unknown>): string | undefined {
  const fromProcess = typeof process !== 'undefined' ? process.env?.[name] : undefined;
  if (typeof fromProcess === 'string' && fromProcess.length > 0) return fromProcess;
  const fromCf = cfEnv?.[name];
  return typeof fromCf === 'string' && fromCf.length > 0 ? fromCf : undefined;
}

function parseNonNegativeInt(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export function parseShortUrlConfig(read: (name: string) => string | undefined): ShortUrlRuntimeConfig {
  const enabledRaw = read('SHORT_URL_ENABLED')?.trim().toLowerCase();
  const enabled = !(enabledRaw === 'false' || enabledRaw === '0' || enabledRaw === 'off');

  return {
    enabled,
    dailyQuota: parseNonNegativeInt(read('SHORT_URL_DAILY_QUOTA'), DEFAULT_DAILY_QUOTA),
    ipLimitPerMinute: parseNonNegativeInt(read('SHORT_URL_IP_LIMIT_PER_MIN'), DEFAULT_IP_LIMIT_PER_MINUTE),
    allowedOrigins: (read('SHORT_URL_ALLOWED_ORIGINS') || '')
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean),
  };
}

export async function getShortUrlConfig(): Promise<ShortUrlRuntimeConfig> {
  const cfEnv = await readCloudflareEnv();
  return parseShortUrlConfig((name) => pick(name, cfEnv));
}
