import { convert, type FormatType } from '@/lib/core';
import {
  MAX_LONG_URL_LENGTH,
  MAX_RAW_CONFIG_BYTES,
  SHORTENABLE_FORMATS,
  SHORT_URL_TTL_OPTIONS,
  type MyUrlsResponse,
  type ShortUrlRecord,
  type ShortUrlTtlPreset,
} from './types';
import { generateRandomShortKey, validateCustomShortKey } from './keygen';
import { decodeMyUrlsLongUrl, isPrivateOrReservedHostname } from './ssrf';
import { compressStringGzipBase64, decompressStringGzipBase64 } from './compression';
import type { IShortUrlStore } from './storage';

export interface CreateShortUrlInput {
  /** Base origin of the current service (e.g. https://clashconverter.com) */
  baseOrigin: string;
  /** Mode 1 (MyUrls standard): target long URL (plain or Base64 encoded) */
  longUrl?: string;
  /** Mode 2a (Compact snapshot hosting): canonical proxy URI links (~1-5 KB) to regenerate config on GET */
  sourceInput?: string;
  /** Mode 2b (ClashConverter raw snapshot hosting): direct converted config text */
  content?: string;
  /** Output format when hosting snapshot */
  format?: FormatType;
  /** Optional user-defined custom short key */
  shortKey?: string;
  /** Optional TTL preset ('24h' | '7d' | '30d' | '365d') */
  ttl?: ShortUrlTtlPreset;
  /** Allow redirecting to same-origin /api/sub or /en#share=... while preventing infinite /s/* loops */
  allowSameOriginAppPaths?: boolean;
}

function resolveTtlSeconds(ttl: string | undefined, defaultPreset: ShortUrlTtlPreset): number {
  if (ttl && ttl in SHORT_URL_TTL_OPTIONS) {
    return SHORT_URL_TTL_OPTIONS[ttl as ShortUrlTtlPreset];
  }
  return SHORT_URL_TTL_OPTIONS[defaultPreset];
}

/**
 * Validate a target longUrl for shortening:
 * - Must be HTTP/HTTPS and <= 8192 chars
 * - Must not point to private/loopback addresses (except same-origin in local dev when explicitly allowed)
 * - Must not point to /s/* or /short on the same host (prevents redirect loops, matching MyUrls self-domain guard)
 */
function validateTargetLongUrl(
  rawLongUrl: string,
  baseOrigin: string,
  allowSameOriginAppPaths = true
): { valid: boolean; normalizedUrl?: string; error?: string } {
  const decoded = decodeMyUrlsLongUrl(rawLongUrl);

  if (!decoded) {
    return { valid: false, error: 'longUrl is required' };
  }

  if (decoded.length > MAX_LONG_URL_LENGTH) {
    return { valid: false, error: `longUrl exceeds maximum length of ${MAX_LONG_URL_LENGTH} characters` };
  }

  let targetUrl: URL;
  let originUrl: URL;
  try {
    targetUrl = new URL(decoded);
    originUrl = new URL(baseOrigin);
  } catch {
    return { valid: false, error: 'Invalid longUrl format; must be a valid HTTP or HTTPS URL' };
  }

  if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
    return { valid: false, error: 'Only HTTP and HTTPS URLs can be shortened' };
  }

  const isSameHost = targetUrl.host.toLowerCase() === originUrl.host.toLowerCase();

  if (isSameHost) {
    // Prevent shortening an already-shortened URL or the shortener endpoint itself
    const path = targetUrl.pathname.toLowerCase();
    if (path === '/short' || path.startsWith('/api/short') || path.startsWith('/s/')) {
      return { valid: false, error: 'Cannot shorten an existing short URL or shortener endpoint' };
    }
    if (!allowSameOriginAppPaths) {
      return { valid: false, error: 'Cannot shorten URLs pointing to this shortener domain' };
    }
  } else if (isPrivateOrReservedHostname(targetUrl.hostname)) {
    return { valid: false, error: 'Private or internal network URLs cannot be shortened' };
  }

  return { valid: true, normalizedUrl: targetUrl.toString() };
}

/**
 * Core Short URL creation service implementing CareyWang/MyUrls semantics + raw config snapshot hosting
 */
export class ShortUrlBackendService {
  constructor(private readonly store: IShortUrlStore) {}

  async createShortUrl(input: CreateShortUrlInput): Promise<MyUrlsResponse> {
    const cleanOrigin = input.baseOrigin.replace(/\/+$/, '');

    // Validate custom shortKey if provided
    let customKey: string | undefined;
    if (input.shortKey && input.shortKey.trim().length > 0) {
      const keyCheck = validateCustomShortKey(input.shortKey);
      if (!keyCheck.valid) {
        return { Code: 0, Message: keyCheck.error || 'Invalid shortKey' };
      }
      customKey = keyCheck.normalized;
    }

    const hasSourceInput = typeof input.sourceInput === 'string' && input.sourceInput.trim().length > 0;
    const hasContent = typeof input.content === 'string' && input.content.trim().length > 0;
    const hasLongUrl = typeof input.longUrl === 'string' && input.longUrl.trim().length > 0;

    if (!hasSourceInput && !hasContent && !hasLongUrl) {
      return { Code: 0, Message: 'Missing required parameter: longUrl, sourceInput, or content' };
    }

    const now = Date.now();
    let recordBase: Omit<ShortUrlRecord, 'key'>;
    let ttlSeconds: number;

    if (hasSourceInput) {
      const byteLength = new TextEncoder().encode(input.sourceInput!).byteLength;
      if (byteLength > MAX_RAW_CONFIG_BYTES) {
        return {
          Code: 0,
          Message: `Configuration size exceeds ${Math.floor(MAX_RAW_CONFIG_BYTES / (1024 * 1024))} MB limit`,
        };
      }

      const format: FormatType =
        input.format && SHORTENABLE_FORMATS.includes(input.format) ? input.format : 'clash-meta';

      // Verify that sourceInput produces non-empty output for the target format
      const preview = convert(input.sourceInput!, 'txt', format);
      if (!preview.output.trim()) {
        return {
          Code: 0,
          Message: `No compatible proxy nodes found for target format "${format}"`,
        };
      }

      ttlSeconds = resolveTtlSeconds(input.ttl, '7d');
      const shouldCompress = byteLength > 4096;

      recordBase = {
        type: 'source-nodes',
        sourceInput: shouldCompress ? undefined : input.sourceInput!,
        compressedContent: shouldCompress ? compressStringGzipBase64(input.sourceInput!) : undefined,
        format,
        createdAt: now,
        expiresAt: now + ttlSeconds * 1000,
      };
    } else if (hasContent) {
      const byteLength = new TextEncoder().encode(input.content!).byteLength;
      if (byteLength > MAX_RAW_CONFIG_BYTES) {
        return {
          Code: 0,
          Message: `Configuration size exceeds ${Math.floor(MAX_RAW_CONFIG_BYTES / (1024 * 1024))} MB limit`,
        };
      }

      const format: FormatType =
        input.format && SHORTENABLE_FORMATS.includes(input.format) ? input.format : 'clash-meta';
      ttlSeconds = resolveTtlSeconds(input.ttl, '7d');
      // Gzip compress large configs (e.g. 500 KB Clash YAML with ACL4SSR rules shrinks to ~45 KB)
      const shouldCompress = byteLength > 8192;

      recordBase = {
        type: 'raw-config',
        content: shouldCompress ? undefined : input.content!,
        compressedContent: shouldCompress ? compressStringGzipBase64(input.content!) : undefined,
        format,
        createdAt: now,
        expiresAt: now + ttlSeconds * 1000,
      };
    } else {
      const urlCheck = validateTargetLongUrl(
        input.longUrl!,
        cleanOrigin,
        input.allowSameOriginAppPaths ?? true
      );
      if (!urlCheck.valid || !urlCheck.normalizedUrl) {
        return { Code: 0, Message: urlCheck.error || 'Invalid longUrl' };
      }

      // MyUrls default TTL is 365 days
      ttlSeconds = resolveTtlSeconds(input.ttl, '365d');
      recordBase = {
        type: 'redirect',
        longUrl: urlCheck.normalizedUrl,
        createdAt: now,
        expiresAt: now + ttlSeconds * 1000,
      };
    }

    // Atomic non-overwrite write
    if (customKey) {
      const record: ShortUrlRecord = { key: customKey, ...recordBase };
      const saved = await this.store.putIfAbsent(record, ttlSeconds);
      if (!saved) {
        return { Code: 0, Message: `Short key "${customKey}" already exists` };
      }

      return {
        Code: 1,
        ShortUrl: `${cleanOrigin}/s/${customKey}`,
        ShortKey: customKey,
        ExpiresAt: new Date(record.expiresAt).toISOString(),
      };
    }

    // Random 7-char Base62 key generation with collision retry
    for (let attempt = 0; attempt < 5; attempt++) {
      const generatedKey = generateRandomShortKey();
      const record: ShortUrlRecord = { key: generatedKey, ...recordBase };
      const saved = await this.store.putIfAbsent(record, ttlSeconds);
      if (saved) {
        return {
          Code: 1,
          ShortUrl: `${cleanOrigin}/s/${generatedKey}`,
          ShortKey: generatedKey,
          ExpiresAt: new Date(record.expiresAt).toISOString(),
        };
      }
    }

    return { Code: 0, Message: 'Failed to allocate a unique short key; please retry' };
  }

  async resolveKey(key: string): Promise<ShortUrlRecord | null> {
    const trimmed = key.trim();
    if (!trimmed || trimmed.length > 32) return null;
    return this.store.get(trimmed);
  }

  /**
   * Materialize the final configuration body for a resolved `raw-config` or `source-nodes` record
   */
  renderConfigContent(record: ShortUrlRecord, overrideFormat?: FormatType): { content: string; format: FormatType } | null {
    const format: FormatType =
      overrideFormat && SHORTENABLE_FORMATS.includes(overrideFormat)
        ? overrideFormat
        : record.format || 'clash-meta';

    if (record.type === 'source-nodes') {
      const rawNodes = record.compressedContent
        ? decompressStringGzipBase64(record.compressedContent)
        : record.sourceInput;
      if (!rawNodes) return null;

      const converted = convert(rawNodes, 'txt', format);
      return { content: converted.output, format };
    }

    if (record.type === 'raw-config') {
      const body = record.compressedContent
        ? decompressStringGzipBase64(record.compressedContent)
        : record.content;
      if (typeof body !== 'string') return null;

      return { content: body, format };
    }

    return null;
  }
}
