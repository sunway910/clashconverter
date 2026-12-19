import { NextRequest, NextResponse } from 'next/server';
import type { FormatType } from '@/lib/core/interfaces';
import { resolveShortUrlStore } from '@/lib/shorturl/storage';
import { ShortUrlBackendService } from '@/lib/shorturl/service';
import { getResponseHeadersForFormat } from '@/lib/shorturl/response-headers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Short URL Resolution Endpoint (`GET /s/:key`)
 * - Redirect records (`type === 'redirect'`) issue an HTTP 302 Found redirect (matching CareyWang/MyUrls)
 * - Snapshot config records (`type === 'raw-config'`) stream the converted YAML/JSON/Conf directly to proxy clients,
 *   or return JSON metadata when `?json=1` is requested by the web editor
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const { key } = await context.params;
  const store = await resolveShortUrlStore();
  const service = new ShortUrlBackendService(store);
  const record = await service.resolveKey(key);

  if (!record) {
    return NextResponse.json(
      { Code: 0, Message: 'Short link not found or has expired' },
      {
        status: 404,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Robots-Tag': 'noindex, nofollow',
        },
      }
    );
  }

  if (record.type === 'redirect' && record.longUrl) {
    return NextResponse.redirect(record.longUrl, {
      status: 302,
      headers: {
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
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
      return NextResponse.json(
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
          },
        }
      );
    }

    return new NextResponse(rendered.content, {
      status: 200,
      headers: {
        ...getResponseHeadersForFormat(rendered.format, `sub-${record.key}`),
        'Cache-Control': 'private, no-store, must-revalidate',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }

  return NextResponse.json(
    { Code: 0, Message: 'Invalid short link record' },
    { status: 500 }
  );
}
