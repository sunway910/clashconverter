import { z } from 'zod';
import type { FormatType } from '@/lib/core/interfaces';

/**
 * Reserved short keys that cannot be registered (aligned with CareyWang/MyUrls + ClashConverter routes)
 */
export const RESERVED_SHORT_KEYS = new Set([
  'short',
  'api',
  'admin',
  'en',
  'zh',
  's',
  'sub',
  'about',
  'resources',
  'static',
  '_next',
  '_vercel',
  'robots.txt',
  'sitemap.xml',
  'llms.txt',
  'llms-full.txt',
  'favicon.ico',
  'favicon.svg',
]);

/**
 * Supported TTL presets (in seconds).
 * Capped at 30 days (default 7 days) to limit storage accumulation / KV billing.
 */
export const SHORT_URL_TTL_OPTIONS = {
  '24h': 60 * 60 * 24,
  '7d': 60 * 60 * 24 * 7,
  '30d': 60 * 60 * 24 * 30,
} as const;

export type ShortUrlTtlPreset = keyof typeof SHORT_URL_TTL_OPTIONS;

export const DEFAULT_TTL_PRESET: ShortUrlTtlPreset = '7d';

/**
 * Valid output formats for hosted config snapshots and /api/sub
 */
export const SHORTENABLE_FORMATS: readonly FormatType[] = [
  'clash-meta',
  'clash-premium',
  'sing-box',
  'loon',
  'quantumultx',
  'surfboard',
  'txt',
] as const;

export type ShortRecordType = 'redirect' | 'raw-config' | 'source-nodes';

export interface ShortUrlRecord {
  key: string;
  type: ShortRecordType;
  /** Target URL when type === 'redirect' */
  longUrl?: string;
  /** Hosted config text when type === 'raw-config' */
  content?: string;
  /** Gzip+Base64 compressed payload when content or sourceInput is compressed */
  compressedContent?: string;
  /** Compact proxy URI links when type === 'source-nodes' (regenerates full config on GET /s/:key) */
  sourceInput?: string;
  /** Output format for Content-Type and filename headers when type === 'raw-config' | 'source-nodes' */
  format?: FormatType;
  createdAt: number;
  expiresAt: number;
}

/**
 * CareyWang/MyUrls compatible response structure
 * Success: { Code: 1, ShortUrl: "https://...", ShortKey?: "...", ExpiresAt?: "..." }
 * Failure: { Code: 0, Message: "..." }
 */
export interface MyUrlsResponse {
  Code: 0 | 1;
  ShortUrl?: string;
  ShortKey?: string;
  ExpiresAt?: string;
  Message?: string;
  /** Machine-readable error (extension): maps to HTTP status in the route handler */
  ErrorCode?: 'DISABLED' | 'QUOTA_EXCEEDED' | 'RATE_LIMITED' | 'ORIGIN_NOT_ALLOWED';
}

/**
 * Custom shortKey validation schema (aligned with CareyWang/MyUrls: [a-zA-Z0-9_-]{1,20})
 */
export const shortKeySchema = z
  .string()
  .trim()
  .min(1, 'Short key cannot be empty')
  .max(20, 'Short key cannot exceed 20 characters')
  .regex(/^[a-zA-Z0-9_-]+$/, 'Short key can only contain letters, numbers, hyphens (-), and underscores (_)')
  .refine((val) => !RESERVED_SHORT_KEYS.has(val.toLowerCase()), {
    message: 'This short key is reserved by the system',
  });

/**
 * Maximum sizes (MyUrls uses 8192 chars for longUrl).
 * - sourceInput: compact proxy links regenerated into full config on demand
 * - raw config: already-converted config text (fallback path)
 */
export const MAX_LONG_URL_LENGTH = 8192;
export const MAX_SOURCE_INPUT_BYTES = 1024 * 1024;
export const MAX_RAW_CONFIG_BYTES = 1024 * 1024;
