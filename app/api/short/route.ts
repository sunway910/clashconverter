import { NextRequest, NextResponse } from 'next/server';
import type { FormatType } from '@/lib/core/interfaces';
import { resolveShortUrlStore } from '@/lib/shorturl/storage';
import { ShortUrlBackendService } from '@/lib/shorturl/service';
import { getShortUrlConfig } from '@/lib/shorturl/config';
import { evaluateCors, getClientIp, getRequestOrigin } from '@/lib/shorturl/cors';
import { checkIpRateLimit } from '@/lib/shorturl/ratelimit';
import type { MyUrlsResponse, ShortUrlTtlPreset } from '@/lib/shorturl/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ERROR_STATUS: Record<NonNullable<MyUrlsResponse['ErrorCode']>, number> = {
  DISABLED: 503,
  QUOTA_EXCEEDED: 429,
  RATE_LIMITED: 429,
  ORIGIN_NOT_ALLOWED: 403,
};

function errorResponse(
  ErrorCode: NonNullable<MyUrlsResponse['ErrorCode']>,
  Message: string,
  headers: Record<string, string> = {}
) {
  return NextResponse.json(
    { Code: 0, ErrorCode, Message } satisfies MyUrlsResponse,
    { status: ERROR_STATUS[ErrorCode], headers: { ...headers, 'Cache-Control': 'no-store' } }
  );
}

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

export async function OPTIONS(request: NextRequest) {
  const config = await getShortUrlConfig();
  const cors = evaluateCors(request, config.allowedOrigins);
  if (!cors.allowed) {
    return new NextResponse(null, { status: 403, headers: cors.headers });
  }
  return new NextResponse(null, { status: 204, headers: cors.headers });
}

/**
 * CareyWang/MyUrls-compatible short URL creation endpoint
 * Supports JSON, FormData, and x-www-form-urlencoded payloads
 *
 * Guard order (cheapest first, before any KV access):
 *   kill switch -> same-origin CORS -> per-IP limiter -> validation -> daily quota -> write
 */
export async function POST(request: NextRequest) {
  let corsHeaders: Record<string, string> = {};
  try {
    const config = await getShortUrlConfig();

    if (!config.enabled) {
      return errorResponse('DISABLED', 'The short link service is temporarily disabled.');
    }

    const cors = evaluateCors(request, config.allowedOrigins);
    if (!cors.allowed) {
      return errorResponse('ORIGIN_NOT_ALLOWED', 'Cross-origin requests are not allowed.', cors.headers);
    }
    corsHeaders = cors.headers;

    if (!checkIpRateLimit(getClientIp(request), config.ipLimitPerMinute)) {
      return errorResponse('RATE_LIMITED', 'Too many requests. Please slow down and retry in a minute.', corsHeaders);
    }

    const payload = await parseIncomingShortRequest(request);
    const store = await resolveShortUrlStore();
    const service = new ShortUrlBackendService(store, { dailyQuota: config.dailyQuota });

    const baseOrigin = getRequestOrigin(request);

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

    if (result.Code === 0 && result.ErrorCode) {
      return errorResponse(result.ErrorCode, result.Message || 'Request rejected', corsHeaders);
    }

    // Note: CareyWang/MyUrls returns HTTP 200 with { Code: 1 | 0, ShortUrl | Message }
    return NextResponse.json(result, {
      status: 200,
      headers: {
        ...corsHeaders,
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
        headers: corsHeaders,
      }
    );
  }
}
