import type { FormatType } from '@/lib/core/interfaces';
import type { MyUrlsResponse, ShortUrlTtlPreset } from './types';

export interface SharePayload {
  v: 1;
  inFmt: FormatType;
  outFmt: FormatType;
  input: string;
}

export interface ShortBackendOption {
  id: 'builtin' | 'env-myurls' | 'custom';
  labelKey: 'builtin' | 'envMyurls' | 'custom';
  endpoint: string;
}

export interface ShortHistoryItem {
  shortUrl: string;
  mode: 'dynamic-sub' | 'snapshot-sub' | 'web-share';
  format: FormatType;
  createdAt: number;
  expiresAt?: string;
}

const HISTORY_STORAGE_KEY = 'clashconverter_short_history_v1';
const HISTORY_MAX_ITEMS = 10;

/**
 * Encode UTF-8 string to URL-safe Base64 (works in browser & Node 24)
 */
export function encodeBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Encode UTF-8 string to standard Base64 (used by CareyWang/MyUrls FormData `longUrl`)
 */
export function encodeStandardBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Decode URL-safe Base64 back to UTF-8 string
 */
export function decodeBase64Url(b64url: string): string {
  const normalized = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}

/**
 * Compress & encode editor state for zero-storage web `#share=` links
 * Uses CompressionStream('deflate-raw') when available, with plain Base64URL prefix fallback
 */
export async function encodeWebShareHash(payload: SharePayload): Promise<string> {
  const json = JSON.stringify(payload);

  if (typeof CompressionStream !== 'undefined') {
    try {
      const inputBytes = new TextEncoder().encode(json);
      const stream = new Blob([inputBytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      const compressedBuffer = await new Response(stream).arrayBuffer();
      const compressedBytes = new Uint8Array(compressedBuffer);
      let binary = '';
      for (let i = 0; i < compressedBytes.length; i++) {
        binary += String.fromCharCode(compressedBytes[i]);
      }
      const b64 = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      return `z.${b64}`;
    } catch {
      // Fallback to uncompressed Base64URL
    }
  }

  return `u.${encodeBase64Url(json)}`;
}

/**
 * Decode `#share=` token back into editor state
 */
export async function decodeWebShareHash(token: string): Promise<SharePayload | null> {
  try {
    if (token.startsWith('z.') && typeof DecompressionStream !== 'undefined') {
      const b64 = token.slice(2).replace(/-/g, '+').replace(/_/g, '/');
      const padded = b64.padEnd(Math.ceil(b64.length / 4) * 4, '=');
      const binary = atob(padded);
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      const decompressedBuffer = await new Response(stream).arrayBuffer();
      const json = new TextDecoder('utf-8').decode(decompressedBuffer);
      const parsed = JSON.parse(json) as SharePayload;
      if (parsed && parsed.v === 1 && typeof parsed.input === 'string') {
        return parsed;
      }
      return null;
    }

    const rawToken = token.startsWith('u.') ? token.slice(2) : token;
    const json = decodeBase64Url(rawToken);
    const parsed = JSON.parse(json) as SharePayload;
    if (parsed && parsed.v === 1 && typeof parsed.input === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Build the stateless dynamic `/api/sub` subscription URL (sub-web style)
 */
export function buildDynamicSubscriptionUrl(params: {
  origin: string;
  subscriptionUrl: string;
  targetFormat: FormatType;
  include?: string;
  exclude?: string;
}): string {
  const cleanOrigin = params.origin.replace(/\/+$/, '');
  const url = new URL(`${cleanOrigin}/api/sub`);
  url.searchParams.set('target', params.targetFormat);
  url.searchParams.set('url', params.subscriptionUrl.trim());
  if (params.include?.trim()) {
    url.searchParams.set('include', params.include.trim());
  }
  if (params.exclude?.trim()) {
    url.searchParams.set('exclude', params.exclude.trim());
  }
  return url.toString();
}

/**
 * Return available shortener backend options (`shortTypes`, inspired by sub-web-modify)
 */
export function getShortBackendOptions(): ShortBackendOption[] {
  const options: ShortBackendOption[] = [
    {
      id: 'builtin',
      labelKey: 'builtin',
      endpoint: '/api/short',
    },
  ];

  const envMyUrls = process.env.NEXT_PUBLIC_MYURLS_API;
  if (envMyUrls && envMyUrls.trim().length > 0) {
    options.push({
      id: 'env-myurls',
      labelKey: 'envMyurls',
      endpoint: envMyUrls.trim(),
    });
  }

  options.push({
    id: 'custom',
    labelKey: 'custom',
    endpoint: '',
  });

  return options;
}

/**
 * Request a short URL from either the built-in endpoint or an external CareyWang/MyUrls server
 */
export async function requestShortUrl(params: {
  endpoint: string;
  longUrl?: string;
  sourceInput?: string;
  content?: string;
  format?: FormatType;
  shortKey?: string;
  ttl?: ShortUrlTtlPreset;
}): Promise<{ shortUrl: string; expiresAt?: string }> {
  const endpoint = params.endpoint.trim();
  if (!endpoint) {
    throw new Error('Shortener API endpoint is required');
  }

  const isExternalEndpoint = /^https?:\/\//i.test(endpoint);

  // External CareyWang/MyUrls servers expect multipart/form-data with Base64 `longUrl` and `shortKey`
  if (isExternalEndpoint && params.longUrl) {
    const formData = new FormData();
    formData.append('longUrl', encodeStandardBase64(params.longUrl));
    if (params.shortKey?.trim()) {
      formData.append('shortKey', params.shortKey.trim());
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      body: formData,
    });

    const data = (await res.json()) as MyUrlsResponse;
    if (data.Code === 1 && data.ShortUrl) {
      return { shortUrl: data.ShortUrl, expiresAt: data.ExpiresAt };
    }
    throw new Error(data.Message || 'External MyUrls server failed to generate short URL');
  }

  // Built-in `/api/short` supports MyUrls `longUrl`, compact `sourceInput` nodes, and direct `content`
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      longUrl: params.longUrl ? encodeStandardBase64(params.longUrl) : undefined,
      sourceInput: params.sourceInput,
      content: params.content,
      format: params.format,
      shortKey: params.shortKey?.trim() || undefined,
      ttl: params.ttl,
    }),
  });

  const data = (await res.json()) as MyUrlsResponse;
  if (data.Code === 1 && data.ShortUrl) {
    return { shortUrl: data.ShortUrl, expiresAt: data.ExpiresAt };
  }

  throw new Error(data.Message || 'Failed to generate short URL');
}

/**
 * Generate one-click client import deep links (sub-web style)
 */
export function buildAllClientImportSchemes(subscriptionUrl: string): {
  clash: string;
  singBox: string;
  loon: string;
  quantumultX: string;
  shadowrocket: string;
} {
  const encoded = encodeURIComponent(subscriptionUrl);
  return {
    clash: `clash://install-config?url=${encoded}&name=${encodeURIComponent('ClashConverter')}`,
    singBox: `sing-box://import-remote-profile?url=${encoded}#ClashConverter`,
    loon: `loon://import?sub=${encoded}`,
    quantumultX: `quantumult-x:///add-resource?remote-resource=${encodeURIComponent(
      JSON.stringify({ server_remote: [`${subscriptionUrl}, tag=ClashConverter`] })
    )}`,
    shadowrocket: `sub://${encodeStandardBase64(subscriptionUrl)}`,
  };
}

export function buildClientImportSchemeUrl(
  subscriptionUrl: string,
  format: FormatType
): { schemeUrl: string; clientName: string } | null {
  const schemes = buildAllClientImportSchemes(subscriptionUrl);

  switch (format) {
    case 'clash-meta':
    case 'clash-premium':
      return {
        schemeUrl: schemes.clash,
        clientName: 'Clash',
      };
    case 'sing-box':
      return {
        schemeUrl: schemes.singBox,
        clientName: 'Sing-Box',
      };
    case 'loon':
      return {
        schemeUrl: schemes.loon,
        clientName: 'Loon',
      };
    case 'quantumultx':
      return {
        schemeUrl: schemes.quantumultX,
        clientName: 'Quantumult X',
      };
    case 'txt':
      return {
        schemeUrl: schemes.shadowrocket,
        clientName: 'Shadowrocket',
      };
    default:
      return null;
  }
}

/**
 * LocalStorage TTL-aware history helper for recently created short links
 */
export function loadShortUrlHistory(): ShortHistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const items = JSON.parse(raw) as ShortHistoryItem[];
    const now = Date.now();
    return items.filter((item) => {
      if (!item.expiresAt) return true;
      const exp = Date.parse(item.expiresAt);
      return Number.isNaN(exp) || exp > now;
    });
  } catch {
    return [];
  }
}

export function saveShortUrlHistoryItem(item: ShortHistoryItem): ShortHistoryItem[] {
  if (typeof window === 'undefined') return [];
  const current = loadShortUrlHistory().filter((existing) => existing.shortUrl !== item.shortUrl);
  const updated = [item, ...current].slice(0, HISTORY_MAX_ITEMS);
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage quota errors
  }
  return updated;
}

export function clearShortUrlHistory(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
