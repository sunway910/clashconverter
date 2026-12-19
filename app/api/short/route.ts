import { NextRequest, NextResponse } from 'next/server';
import type { FormatType } from '@/lib/core/interfaces';
import { resolveShortUrlStore } from '@/lib/shorturl/storage';
import { ShortUrlBackendService } from '@/lib/shorturl/service';
import type { ShortUrlTtlPreset } from '@/lib/shorturl/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

interface ParsedShortRequest {
  longUrl?: string;
  shortKey?: string;
  sourceInput?: string;
  content?: string;
  format?: FormatType;
  ttl?: ShortUrlTtlPreset;
}

async function parseIncomingShortRequest(request: NextRequest): Promise<ParsedShortRequest> {
  const contentType = (request.headers.get('content-type') || '').toLowerCase();

  if (contentType.includes('application/json')) {
    const json = (await request.json()) as Record<string, unknown>;
    return {
      longUrl: typeof json.longUrl === 'string' ? json.longUrl : undefined,
      shortKey: typeof json.shortKey === 'string' ? json.shortKey : undefined,
      sourceInput: typeof json.sourceInput === 'string' ? json.sourceInput : undefined,
      content: typeof json.content === 'string' ? json.content : undefined,
      format: typeof json.format === 'string' ? (json.format as FormatType) : undefined,
      ttl: typeof json.ttl === 'string' ? (json.ttl as ShortUrlTtlPreset) : undefined,
    };
  }

  if (
    contentType.includes('multipart/form-data') ||
    contentType.includes('application/x-www-form-urlencoded')
  ) {
    const formData = await request.formData();
    const getStr = (key: string) => {
      const val = formData.get(key);
      return typeof val === 'string' ? val : undefined;
    };
    return {
      longUrl: getStr('longUrl'),
      shortKey: getStr('shortKey'),
      sourceInput: getStr('sourceInput'),
      content: getStr('content'),
      format: getStr('format') as FormatType | undefined,
      ttl: getStr('ttl') as ShortUrlTtlPreset | undefined,
    };
  }

  // Fallback: try JSON first, then URLSearchParams
  const rawText = await request.text();
  try {
    const json = JSON.parse(rawText) as Record<string, unknown>;
    return {
      longUrl: typeof json.longUrl === 'string' ? json.longUrl : undefined,
      shortKey: typeof json.shortKey === 'string' ? json.shortKey : undefined,
      sourceInput: typeof json.sourceInput === 'string' ? json.sourceInput : undefined,
      content: typeof json.content === 'string' ? json.content : undefined,
      format: typeof json.format === 'string' ? (json.format as FormatType) : undefined,
      ttl: typeof json.ttl === 'string' ? (json.ttl as ShortUrlTtlPreset) : undefined,
    };
  } catch {
    const params = new URLSearchParams(rawText);
    return {
      longUrl: params.get('longUrl') ?? undefined,
      shortKey: params.get('shortKey') ?? undefined,
      sourceInput: params.get('sourceInput') ?? undefined,
      content: params.get('content') ?? undefined,
      format: (params.get('format') as FormatType | null) ?? undefined,
      ttl: (params.get('ttl') as ShortUrlTtlPreset | null) ?? undefined,
    };
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * CareyWang/MyUrls-compatible short URL creation endpoint
 * Supports JSON, FormData, and x-www-form-urlencoded payloads
 */
export async function POST(request: NextRequest) {
  try {
    const payload = await parseIncomingShortRequest(request);
    const store = await resolveShortUrlStore();
    const service = new ShortUrlBackendService(store);

    const forwardedHost = request.headers.get('x-forwarded-host') || request.headers.get('host');
    const forwardedProto = request.headers.get('x-forwarded-proto') || request.nextUrl.protocol.replace(':', '');
    const baseOrigin = forwardedHost
      ? `${forwardedProto}://${forwardedHost}`
      : request.nextUrl.origin;

    const result = await service.createShortUrl({
      baseOrigin,
      longUrl: payload.longUrl,
      shortKey: payload.shortKey,
      sourceInput: payload.sourceInput,
      content: payload.content,
      format: payload.format,
      ttl: payload.ttl,
      allowSameOriginAppPaths: true,
    });

    // Note: CareyWang/MyUrls returns HTTP 200 with { Code: 1 | 0, ShortUrl | Message }
    return NextResponse.json(result, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        Code: 0,
        Message: error instanceof Error ? error.message : 'Failed to create short URL',
      },
      {
        status: 200,
        headers: CORS_HEADERS,
      }
    );
  }
}
