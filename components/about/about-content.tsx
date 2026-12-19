/**
 * About Page Content Component
 * Server-rendered for optimal GEO & AI Search Citability (/geo:citability & /geo:content)
 */

import { getTranslations } from 'next-intl/server';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { GEO_PROTOCOL_COMPATIBILITY } from '@/lib/llms';

export async function AboutContent({ locale = 'en' }: { locale?: string }) {
  const t = await getTranslations();
  const isZh = locale === 'zh';
  const homePath = isZh ? '/zh' : '/en';

  return (
    <article className="w-full max-w-4xl mx-auto px-4 py-12 md:py-16">
      {/* Back button */}
      <div className="mb-8">
        <Link href={homePath}>
          <Button variant="ghost" size="sm" className="gap-2">
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">{t('backToHome')}</span>
          </Button>
        </Link>
      </div>

      {/* H1 - Main heading */}
      <h1 className="text-3xl md:text-4xl lg:text-5xl font-bold text-center mb-8 text-stone-900 dark:text-stone-100">
        {t('seoContent.title')}
      </h1>

      {/* Main content with target keywords */}
      <div className="prose prose-stone dark:prose-invert max-w-none mb-12">
        <p className="text-lg leading-relaxed text-stone-700 dark:text-stone-300 mb-6">
          {t('seoContent.intro')}
        </p>

        <p className="text-base leading-relaxed text-stone-600 dark:text-stone-400 mb-6">
          {t('seoContent.privacy')}
        </p>

        {/* H2 - Features section */}
        <h2 className="border-t border-stone-200 dark:border-stone-800 pt-10 text-center text-2xl md:text-3xl font-bold mt-10 mb-6 text-stone-900 dark:text-stone-100">
          {t('seoContent.features.title')}
        </h2>

        <ul className="space-y-3 mb-8">
          {(t.raw('seoContent.features.items') as string[]).map((item: string, index: number) => (
            <li key={index} className="flex items-start">
              <span className="text-green-500 dark:text-green-400 mr-2">✓</span>
              <span className="text-stone-700 dark:text-stone-300">{item}</span>
            </li>
          ))}
        </ul>

        {/* H2 - Supported protocols section */}
        <h2 className="border-t border-stone-200 dark:border-stone-800 pt-10 text-center text-2xl md:text-3xl font-bold mt-10 mb-6 text-stone-900 dark:text-stone-100">
          {t('seoContent.protocols.title')}
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8 not-prose">
          {(t.raw('seoContent.protocols.items') as Array<{ name: string; desc: string }>).map((protocol, index) => (
            <Card key={index} className="p-4 border-stone-200 dark:border-stone-800">
              <h3 className="font-semibold text-stone-900 dark:text-stone-100 mb-2">
                {protocol.name}
              </h3>
              <p className="text-sm text-stone-600 dark:text-stone-400">
                {protocol.desc}
              </p>
            </Card>
          ))}
        </div>

        {/* H2 - Kernel & Format Compatibility Table (High AI Citability) */}
        <h2 className="border-t border-stone-200 dark:border-stone-800 pt-10 text-center text-2xl md:text-3xl font-bold mt-10 mb-6 text-stone-900 dark:text-stone-100">
          {isZh ? '各客户端配置格式与协议支持矩阵' : 'Client Format & Protocol Compatibility Matrix'}
        </h2>

        <div className="overflow-x-auto rounded-lg border border-stone-200 dark:border-stone-800 mb-8 not-prose">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-stone-200 dark:border-stone-800 bg-stone-100 dark:bg-stone-900 text-stone-900 dark:text-stone-100">
                <th scope="col" className="py-3 px-4 font-semibold">{isZh ? '目标格式' : 'Target Format'}</th>
                <th scope="col" className="py-3 px-4 font-semibold">{isZh ? '后缀' : 'Extension'}</th>
                <th scope="col" className="py-3 px-4 font-semibold">{isZh ? '支持协议' : 'Supported Protocols'}</th>
                <th scope="col" className="py-3 px-4 font-semibold">{isZh ? '不支持协议' : 'Unsupported'}</th>
                <th scope="col" className="py-3 px-4 font-semibold">{isZh ? '支持平台' : 'Platforms'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 dark:divide-stone-800 text-stone-700 dark:text-stone-300">
              {GEO_PROTOCOL_COMPATIBILITY.map((row) => (
                <tr key={row.format}>
                  <td className="py-3 px-4 font-semibold text-stone-900 dark:text-stone-100 whitespace-nowrap">{row.format}</td>
                  <td className="py-3 px-4 font-mono text-xs">{row.extension}</td>
                  <td className="py-3 px-4">{row.supported.join(', ')}</td>
                  <td className="py-3 px-4">
                    {row.unsupported.length > 0
                      ? row.unsupported.join(', ')
                      : isZh
                        ? '无（全部支持）'
                        : 'None (All 9)'}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">{row.platforms}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* H2 - How to use section */}
        <h2 className="text-2xl md:text-3xl font-bold mt-10 mb-6 text-stone-900 dark:text-stone-100 border-t border-stone-200 dark:border-stone-800 pt-10 text-center">
          {t('seoContent.howToUse.title')}
        </h2>

        <ol className="space-y-4 mb-8 list-none pl-0 not-prose">
          {(t.raw('seoContent.howToUse.steps') as Array<{ title: string; desc: string }>).map((step, index) => (
            <li key={index} className="flex gap-4">
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-stone-900 dark:bg-stone-100 text-stone-100 dark:text-stone-900 flex items-center justify-center font-bold text-sm">
                {index + 1}
              </div>
              <div>
                <h3 className="font-semibold text-stone-900 dark:text-stone-100 mb-1">
                  {step.title}
                </h3>
                <p className="text-stone-600 dark:text-stone-400">
                  {step.desc}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* H2 - Open source & maintenance */}
      <h2 className="text-2xl md:text-3xl font-bold mt-10 mb-6 text-stone-900 dark:text-stone-100 border-t border-stone-200 dark:border-stone-800 pt-10 text-center">
        {t('aboutExtras.openSourceTitle')}
      </h2>
      <div className="mb-8">
        {(t.raw('aboutExtras.openSourceParagraphs') as string[]).map((paragraph: string, index: number) => (
          <p key={index} className="text-base leading-relaxed text-stone-600 dark:text-stone-400 mb-3">
            {paragraph}
          </p>
        ))}
      </div>

      {/* FAQ Section - Native details/summary so all answers are always present in SSR HTML for AI citations */}
      <div className="border-t border-stone-200 dark:border-stone-800 pt-10">
        <h2 className="text-2xl md:text-3xl font-bold mb-8 text-center text-stone-900 dark:text-stone-100">
          {t('seoContent.faq.title')}
        </h2>

        <div className="w-full max-w-3xl mx-auto divide-y divide-stone-200 dark:divide-stone-800">
          {(t.raw('seoContent.faq.items') as Array<{ q: string; a: string }>).map((faq, index) => (
            <details key={index} className="group py-4" open={index < 4}>
              <summary className="flex cursor-pointer list-none items-center justify-between font-medium text-left text-stone-900 dark:text-stone-100 hover:text-stone-700 dark:hover:text-stone-300">
                <span>{faq.q}</span>
                <span className="ml-4 transition-transform duration-200 group-open:rotate-180 text-stone-500">▾</span>
              </summary>
              <p className="mt-3 text-sm md:text-base leading-relaxed text-stone-600 dark:text-stone-400">
                {faq.a}
              </p>
            </details>
          ))}
        </div>
      </div>

      {/* CTA Section */}
      <div className="mt-12 text-center">
        <p className="text-lg text-stone-700 dark:text-stone-300 mb-4">
          {t('seoContent.cta.text')}
        </p>
        <Link href={homePath}>
          <Button size="lg" className="bg-stone-900 dark:bg-stone-100 text-stone-100 dark:text-stone-900 hover:bg-stone-800 dark:hover:bg-stone-200">
            {t('seoContent.cta.button')}
          </Button>
        </Link>
      </div>
    </article>
  );
}
