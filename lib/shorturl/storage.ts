import type { ShortUrlRecord } from './types';

/**
 * Minimal Cloudflare KVNamespace interface to avoid coupling non-worker unit tests
 */
export interface KvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

/**
 * Storage contract for short URL records (supports atomic non-overwrite putIfAbsent per MyUrls spec)
 */
export interface IShortUrlStore {
  get(key: string): Promise<ShortUrlRecord | null>;
  /**
   * Atomically store record only if key does not currently exist (or has expired).
   * Returns true if stored, false if key is already occupied.
   */
  putIfAbsent(record: ShortUrlRecord, ttlSeconds: number): Promise<boolean>;
}

const KV_KEY_PREFIX = 'short:v1:';

/**
 * Cloudflare Workers KV Store Adapter
 */
export class CloudflareKvShortUrlStore implements IShortUrlStore {
  constructor(private readonly kv: KvNamespaceLike) {}

  private toKvKey(key: string): string {
    return `${KV_KEY_PREFIX}${key}`;
  }

  async get(key: string): Promise<ShortUrlRecord | null> {
    const raw = await this.kv.get(this.toKvKey(key));
    if (!raw) return null;

    try {
      const record = JSON.parse(raw) as ShortUrlRecord;
      if (record.expiresAt && record.expiresAt <= Date.now()) {
        return null;
      }
      return record;
    } catch {
      return null;
    }
  }

  async putIfAbsent(record: ShortUrlRecord, ttlSeconds: number): Promise<boolean> {
    const existing = await this.get(record.key);
    if (existing) {
      return false;
    }

    // Cloudflare KV requires expirationTtl >= 60 seconds
    const safeTtl = Math.max(60, Math.floor(ttlSeconds));
    await this.kv.put(this.toKvKey(record.key), JSON.stringify(record), {
      expirationTtl: safeTtl,
    });
    return true;
  }
}

/**
 * Global in-memory store (persists across Next.js dev HMR reloads via globalThis)
 */
declare global {
  // eslint-disable-next-line no-var
  var __CLASH_CONVERTER_SHORT_URL_MAP__: Map<string, ShortUrlRecord> | undefined;
}

function getGlobalMemoryMap(): Map<string, ShortUrlRecord> {
  if (!globalThis.__CLASH_CONVERTER_SHORT_URL_MAP__) {
    globalThis.__CLASH_CONVERTER_SHORT_URL_MAP__ = new Map<string, ShortUrlRecord>();
  }
  return globalThis.__CLASH_CONVERTER_SHORT_URL_MAP__;
}

export class MemoryShortUrlStore implements IShortUrlStore {
  private readonly store: Map<string, ShortUrlRecord>;

  constructor(backingMap?: Map<string, ShortUrlRecord>) {
    this.store = backingMap ?? getGlobalMemoryMap();
  }

  async get(key: string): Promise<ShortUrlRecord | null> {
    const record = this.store.get(key);
    if (!record) return null;

    if (record.expiresAt <= Date.now()) {
      this.store.delete(key);
      return null;
    }

    return record;
  }

  async putIfAbsent(record: ShortUrlRecord, _ttlSeconds: number): Promise<boolean> {
    const existing = await this.get(record.key);
    if (existing) {
      return false;
    }

    // Opportunistic cleanup if map grows large
    if (this.store.size > 2000) {
      const now = Date.now();
      for (const [k, v] of this.store.entries()) {
        if (v.expiresAt <= now) {
          this.store.delete(k);
        }
      }
    }

    this.store.set(record.key, record);
    return true;
  }
}

/**
 * Resolve the active ShortUrlStore at runtime:
 * 1. Uses Cloudflare `SHORT_URLS` KV binding if running on Cloudflare Workers with KV configured
 * 2. Gracefully falls back to in-memory store for local `pnpm dev` and testing
 */
export async function resolveShortUrlStore(): Promise<IShortUrlStore> {
  try {
    const cfModule = await import('@opennextjs/cloudflare');
    const ctx = await cfModule.getCloudflareContext({ async: true });
    const env = ctx?.env as Record<string, unknown> | undefined;
    const kv = env?.SHORT_URLS as KvNamespaceLike | undefined;
    if (kv && typeof kv.get === 'function' && typeof kv.put === 'function') {
      return new CloudflareKvShortUrlStore(kv);
    }
  } catch {
    // Not running inside OpenNext Cloudflare context (e.g., local `next dev` or Vitest)
  }

  return new MemoryShortUrlStore();
}
