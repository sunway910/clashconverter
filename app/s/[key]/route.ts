import { NextRequest, NextResponse } from 'next/server';
import type { FormatType } from '@/lib/core/interfaces';
import { resolveShortUrlStore } from '@/lib/shorturl/storage';
import { ShortUrlBackendService } from '@/lib/shorturl/service';
import { getResponseHeadersForFormat } from '@/lib/shorturl/response-headers';
import { getShortUrlConfig } from '@/lib/shorturl/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Max seconds a resolved short link is cached at the edge (Cache API: free, does not count as KV reads) */
const EDGE_CACHE_MAX_SECONDS = 300;
/** Negative cache for unknown keys, so key scanners do not trigger a KV read per probe */
const EDGE_CACHE_NOT_FOUND_SECONDS = 30;

interface WorkerCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

function getEdgeCache(): WorkerCache | null {
  const cacheStorage = (globalThis as { caches?: { default?: WorkerCache } }).caches;
  return cacheStorage?.default ?? null;
}

async function storeInEdgeCache(cache: WorkerCache | null, request: Request, response: Response, seconds: number) {
  if (!cache || seconds <= 0) return;
  try {
    const cacheable = new Response(response.clone().body, response);
    cacheable.headers.set('Cache-Control', `public, max-age=${seconds}`);
    await cache.put(request, cacheable);
  } catch {
    // Caching is an optimization only
  }
}

/**
 * Short URL Resolution Endpoint (`GET /s/:key`)
 * - Redirect records (`type === 'redirect'`) issue an HTTP 302 Found redirect (matching CareyWang/MyUrls)
 * - Snapshot config records (`type === 'raw-config' | 'source-nodes'`) stream the converted
 *   YAML/JSON/Conf directly to proxy clients, or return JSON metadata when `?json=1` is requested
 *
 * KV cost control: every resolution is served from the per-datacenter edge cache when possible,
 * so repeated subscription refreshes do not hit KV.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const config = await getShortUrlConfig();
  if (!config.enabled) {
    return NextResponse.json(
      { Code: 0, Message: 'The short link service is temporarily disabled.' },
      { status: 503, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } }
    );
  }

  const cache = getEdgeCache();
  if (cache) {
    const hit = await cache.match(request);
    if (hit) {
      const cachedResponse = new Response(hit.body, hit);
      // Keep client-facing caching private even though the edge cache stored a public copy
      cachedResponse.headers.set('Cache-Control', 'private, no-store');
      cachedResponse.headers.set('X-Short-Cache', 'HIT');
      return cachedResponse;
    }
  }

  const { key } = await context.params;
  const store = await resolveShortUrlStore();
  const service = new ShortUrlBackendService(store);
  const record = await service.resolveKey(key);

  if (!record) {
    const notFound = NextResponse.json(
      { Code: 0, Message: 'Short link not found or has expired' },
      {
        status: 404,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      }
    );
    await storeInEdgeCache(cache, request, notFound, EDGE_CACHE_NOT_FOUND_SECONDS);
    return notFound;
  }

  const remainingSeconds = Math.max(0, Math.floor((record.expiresAt - Date.now()) / 1000));
  const cacheSeconds = Math.min(EDGE_CACHE_MAX_SECONDS, remainingSeconds);
  const expiryHeaders = { 'X-Expires-At': new Date(record.expiresAt).toISOString() };

  if (record.type === 'redirect' && record.longUrl) {
    const redirect = NextResponse.redirect(record.longUrl, {
      status: 302,
      headers: {
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex, nofollow',
        ...expiryHeaders,
      },
    });
    await storeInEdgeCache(cache, request, redirect, cacheSeconds);
    return redirect;
  }

  if (record.type === 'raw-config' || record.type === 'source-nodes') {
    const requestedTarget = request.nextUrl.searchParams.get('target') as FormatType | null;
    const rendered = service.renderConfigContent(record, requestedTarget || undefined);

    if (!rendered) {
      return NextResponse.json(
        { Code: 0, Message: 'Failed to materialize short link configuration' },
        { status: 500 }
      );
    }

    // Allow web UI inspection if ?json=1 is passed
    if (request.nextUrl.searchParams.get('json') === '1') {
      const json = NextResponse.json(
        {
          Code: 1,
          format: rendered.format,
          content: rendered.content,
          expiresAt: new Date(record.expiresAt).toISOString(),
        },
        {
          status: 200,
          headers: {
            'Cache-Control': 'private, no-store',
            'X-Robots-Tag': 'noindex, nofollow',
            ...expiryHeaders,
          },
        }
      );
      await storeInEdgeCache(cache, request, json, cacheSeconds);
      return json;
    }

    const dateStr = new Date().toISOString().slice(0, 10);
    const body = new NextResponse(rendered.content, {
      status: 200,
      headers: {
        ...getResponseHeadersForFormat(rendered.format, `clashconverter-${dateStr}`),
        'Cache-Control': 'private, no-store, must-revalidate',
        'X-Robots-Tag': 'noindex, nofollow',
        ...expiryHeaders,
      },
    });
    await storeInEdgeCache(cache, request, body, cacheSeconds);
    return body;
  }

  return NextResponse.json(
    { Code: 0, Message: 'Invalid short link record' },
    { status: 500 }
  );
}
