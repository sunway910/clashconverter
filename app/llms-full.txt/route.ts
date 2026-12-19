import { generateLlmsFullTxt } from '@/lib/llms';
import { seoConfig } from '@/lib/seo';

export const dynamic = 'force-static';

export function GET() {
  const body = generateLlmsFullTxt(seoConfig.siteUrl);

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  });
}
