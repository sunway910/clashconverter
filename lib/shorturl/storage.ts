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
  /**
   * Unconditional write (1 KV write, 0 reads). Only use for freshly generated random keys,
   * where collisions are astronomically unlikely (62^7 ~ 3.5e12).
   */
  put(record: ShortUrlRecord, ttlSeconds: number): Promise<void>;
  /** Read a numeric counter (used for the daily creation quota) */
  getCounter(name: string): Promise<number>;
  /** Overwrite a numeric counter with an expiry */
  setCounter(name: string, value: number, ttlSeconds: number): Promise<void>;
}

const KV_KEY_PREFIX = 'short:v1:';
const KV_COUNTER_PREFIX = 'quota:v1:';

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

    await this.put(record, ttlSeconds);
    return true;
  }

  async put(record: ShortUrlRecord, ttlSeconds: number): Promise<void> {
    // Cloudflare KV requires expirationTtl >= 60 seconds
    const safeTtl = Math.max(60, Math.floor(ttlSeconds));
    await this.kv.put(this.toKvKey(record.key), JSON.stringify(record), {
      expirationTtl: safeTtl,
    });
  }

  async getCounter(name: string): Promise<number> {
    const raw = await this.kv.get(`${KV_COUNTER_PREFIX}${name}`);
    const value = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(value) ? value : 0;
  }

  async setCounter(name: string, value: number, ttlSeconds: number): Promise<void> {
    await this.kv.put(`${KV_COUNTER_PREFIX}${name}`, String(value), {
      expirationTtl: Math.max(60, Math.floor(ttlSeconds)),
    });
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

const sharedMemoryCounters = new Map<string, { value: number; expiresAt: number }>();

export class MemoryShortUrlStore implements IShortUrlStore {
  private readonly store: Map<string, ShortUrlRecord>;
  // Shared across instances so counters survive per-request store construction
  private readonly counters = sharedMemoryCounters;

  constructor(backingMap?: Map<string, ShortUrlRecord>) {
    this.store = backingMap ?? getGlobalMemoryMap();
  }

  async put(record: ShortUrlRecord, _ttlSeconds: number): Promise<void> {
    this.store.set(record.key, record);
  }

  async getCounter(name: string): Promise<number> {
    const entry = this.counters.get(name);
    if (!entry || entry.expiresAt <= Date.now()) return 0;
    return entry.value;
  }

  async setCounter(name: string, value: number, ttlSeconds: number): Promise<void> {
    this.counters.set(name, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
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
/**
 * Candidate KV binding names, checked in order.
 * Override with the plain-text Worker variable `SHORT_URL_KV_BINDING` if you use another name.
 */
const KV_BINDING_CANDIDATES = ['SHORT_URLS', 'ClashConverterKV'];

export async function resolveShortUrlStore(): Promise<IShortUrlStore> {
  try {
    const cfModule = await import('@opennextjs/cloudflare');
    const ctx = await cfModule.getCloudflareContext({ async: true });
    const env = ctx?.env as Record<string, unknown> | undefined;

    const custom = typeof env?.SHORT_URL_KV_BINDING === 'string' ? [env.SHORT_URL_KV_BINDING] : [];
    for (const name of [...custom, ...KV_BINDING_CANDIDATES]) {
      const kv = env?.[name] as KvNamespaceLike | undefined;
      if (kv && typeof kv.get === 'function' && typeof kv.put === 'function') {
        return new CloudflareKvShortUrlStore(kv);
      }
    }
  } catch {
    // Not running inside OpenNext Cloudflare context (e.g., local `next dev` or Vitest)
  }

  return new MemoryShortUrlStore();
}
