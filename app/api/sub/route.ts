import { NextRequest, NextResponse } from 'next/server';
import { FormatFactory, type FormatType } from '@/lib/core';
import type { ProxyNode } from '@/lib/types';
import { detectContentType, parseSubscriptionContent } from '@/lib/subscription';
import { decodeMyUrlsLongUrl, validateExternalHttpUrl } from '@/lib/shorturl/ssrf';
import { SHORTENABLE_FORMATS } from '@/lib/shorturl/types';
import { getResponseHeadersForFormat } from '@/lib/shorturl/response-headers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Hard cap to keep /api/sub from being used as a bulk open proxy
const MAX_MERGED_URLS = 5;

/**
 * Stateless Dynamic Subscription Conversion Endpoint (sub-web / subconverter style)
 *
 * Example:
 * GET /api/sub?target=clash-meta&url=https%3A%2F%2Fexample.com%2Fsub1%7Chttps%3A%2F%2Fexample.com%2Fsub2
 * Optional params:
 * - include: regex pattern to keep matching node names
 * - exclude: regex pattern to drop matching node names
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const rawUrlParam = searchParams.get('url');
    const rawTarget = (searchParams.get('target') || 'clash-meta').toLowerCase() as FormatType;
    const includePattern = searchParams.get('include');
    const excludePattern = searchParams.get('exclude');

    if (!rawUrlParam || !rawUrlParam.trim()) {
      return NextResponse.json({ error: 'Missing required "url" query parameter' }, { status: 400 });
    }

    const targetFormat: FormatType = SHORTENABLE_FORMATS.includes(rawTarget)
      ? rawTarget
      : rawTarget === ('clash' as FormatType)
        ? 'clash-meta'
        : 'clash-meta';

    // Decode Base64 if caller passed Base64-encoded subscription URL(s), then split by '|' for multi-sub merge
    const decodedParam = decodeMyUrlsLongUrl(rawUrlParam);
    const urlList = decodedParam
      .split('|')
      .map((u) => u.trim())
      .filter(Boolean);

    if (urlList.length === 0) {
      return NextResponse.json({ error: 'No valid subscription URL provided' }, { status: 400 });
    }

    if (urlList.length > MAX_MERGED_URLS) {
      return NextResponse.json(
        { error: `Maximum ${MAX_MERGED_URLS} subscription URLs can be merged at once` },
        { status: 400 }
      );
    }

    // Validate every upstream URL against SSRF before making any outbound fetch
    const validatedUrls: URL[] = [];
    for (const singleUrl of urlList) {
      const check = validateExternalHttpUrl(singleUrl);
      if (!check.valid || !check.url) {
        return NextResponse.json(
          { error: `Invalid subscription URL (${singleUrl}): ${check.error}` },
          { status: 400 }
        );
      }
      validatedUrls.push(check.url);
    }

    // Validate optional include/exclude regex filters upfront
    let includeRegex: RegExp | null = null;
    let excludeRegex: RegExp | null = null;
    try {
      if (includePattern) includeRegex = new RegExp(includePattern, 'i');
      if (excludePattern) excludeRegex = new RegExp(excludePattern, 'i');
    } catch {
      return NextResponse.json({ error: 'Invalid regular expression in include/exclude filter' }, { status: 400 });
    }

    const allProxies: ProxyNode[] = [];
    let subscriptionUserinfo: string | null = null;
    let profileUpdateInterval: string | null = null;

    const fetchResults = await Promise.all(
      validatedUrls.map(async (upstreamUrl) => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000);
        try {
          const res = await fetch(upstreamUrl.toString(), {
            signal: controller.signal,
            headers: {
              'User-Agent': 'ClashConverter/1.2 (clash.meta; Mihomo)',
            },
          });
          clearTimeout(timeoutId);

          if (!res.ok) {
            throw new Error(`Upstream returned HTTP ${res.status}`);
          }

          const userInfo = res.headers.get('subscription-userinfo');
          const updateInterval = res.headers.get('profile-update-interval');
          const text = await res.text();
          return { text, userInfo, updateInterval };
        } finally {
          clearTimeout(timeoutId);
        }
      })
    );

    for (const item of fetchResults) {
      if (!subscriptionUserinfo && item.userInfo) {
        subscriptionUserinfo = item.userInfo;
      }
      if (!profileUpdateInterval && item.updateInterval) {
        profileUpdateInterval = item.updateInterval;
      }

      const contentType = detectContentType(item.text);
      if (contentType === 'unknown') {
        continue;
      }

      const parsed = parseSubscriptionContent(item.text, contentType);
      if (parsed.success && parsed.proxies) {
        allProxies.push(...parsed.proxies);
      }
    }

    // Apply optional include/exclude remark filters
    const filteredProxies = allProxies.filter((node) => {
      if (excludeRegex && excludeRegex.test(node.name)) return false;
      if (includeRegex && !includeRegex.test(node.name)) return false;
      return true;
    });

    if (filteredProxies.length === 0) {
      return NextResponse.json(
        { error: 'No valid or compatible proxy nodes found from upstream subscription(s)' },
        { status: 422 }
      );
    }

    const generator = FormatFactory.createGenerator(targetFormat);
    const compatibleProxies = generator.filterProxies(filteredProxies);

    if (compatibleProxies.length === 0) {
      return NextResponse.json(
        { error: `None of the parsed nodes are supported by target format "${targetFormat}"` },
        { status: 422 }
      );
    }

    const output = generator.generate(compatibleProxies);
    const headers: Record<string, string> = {
      ...getResponseHeadersForFormat(targetFormat),
      'Cache-Control': 'no-store, must-revalidate',
    };

    if (subscriptionUserinfo) {
      headers['subscription-userinfo'] = subscriptionUserinfo;
    }
    if (profileUpdateInterval) {
      headers['profile-update-interval'] = profileUpdateInterval;
    }

    return new NextResponse(output, {
      status: 200,
      headers,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to convert subscription';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
