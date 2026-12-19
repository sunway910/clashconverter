import Link from 'next/link';
import { Shield, Cpu, ArrowRightLeft } from 'lucide-react';
import { GEO_PROTOCOL_COMPATIBILITY } from '@/lib/llms';

interface GeoSummarySectionProps {
  locale: string;
}

/**
 * Server-rendered GEO & AI Citability Reference Block
 * Ensures non-JS AI crawlers (GPTBot, ClaudeBot, PerplexityBot, OAI-SearchBot)
 * receive self-contained, quotable definitions, protocol lists, and a structured
 * HTML comparison table directly in the initial SSR response.
 */
export function GeoSummarySection({ locale }: GeoSummarySectionProps) {
  const isZh = locale === 'zh';
  const basePath = isZh ? '/zh' : '/en';

  return (
    <section
      aria-labelledby="geo-overview-heading"
      className="w-full max-w-6xl mx-auto px-4 pb-12 md:pb-16 pt-4 space-y-8"
    >
      <div className="rounded-xl border border-neo-border dark:border-neo-borderDark bg-neo-card/80 dark:bg-neo-cardDark/80 backdrop-blur-sm p-6 md:p-8 space-y-8">
        {/* Quotable Definition Block */}
        <div className="space-y-3">
          <span className="neo-label text-neo-muted dark:text-neo-mutedLight">
            {isZh ? '技术概览与协议兼容性' : 'TECHNICAL OVERVIEW & COMPATIBILITY'}
          </span>
          <h2
            id="geo-overview-heading"
            className="text-xl md:text-2xl font-semibold text-neo-foreground dark:text-white tracking-tight"
          >
            {isZh
              ? '纯前端隐私安全的代理订阅与节点格式转换工具'
              : 'Client-Side Proxy Link & Subscription Configuration Converter'}
          </h2>
          <p className="text-sm md:text-base text-neo-muted dark:text-neo-mutedLight leading-relaxed max-w-4xl">
            {isZh
              ? 'ClashConverter 是一款免费开源的浏览器端代理配置转换工具，支持将 Shadowsocks (SS)、ShadowsocksR (SSR)、VMess、VLESS (XTLS-Reality)、Trojan、Hysteria、Hysteria2、HTTP 与 SOCKS5 共 9 种代理协议链接，一键转换为 Clash Meta (Mihomo) YAML、Clash Premium YAML、Sing-Box JSON、Loon、QuantumultX 与 Surfboard 客户端配置文件。所有节点解析与生成均在本地浏览器内存中完成，零服务器上传，保障节点密码与 UUID 隐私安全。'
              : 'ClashConverter is a free, open-source browser-based proxy configuration converter that transforms 9 proxy protocols — Shadowsocks (SS), ShadowsocksR (SSR), VMess, VLESS (XTLS-Reality), Trojan, Hysteria, Hysteria2, HTTP, and SOCKS5 — into ready-to-use Clash Meta (Mihomo) YAML, Clash Premium YAML, Sing-Box JSON, Loon, QuantumultX, and Surfboard configuration files. All direct link and config conversions run 100% client-side in browser memory without uploading server IPs, UUIDs, or passwords.'}
          </p>
        </div>

        {/* 3 Key Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-lg border border-neo-border dark:border-neo-borderDark bg-neo-canvas/50 dark:bg-neo-canvasDark/50 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-neo-foreground dark:text-white">
              <Shield className="w-4 h-4 text-emerald-500" />
              <h3>{isZh ? '100% 纯前端零上传' : '100% Client-Side Privacy'}</h3>
            </div>
            <p className="text-xs md:text-sm text-neo-muted dark:text-neo-mutedLight leading-relaxed">
              {isZh
                ? '直接粘贴的节点链接与 YAML/JSON 配置完全在本地浏览器通过 TypeScript 与 Zod 校验转换，不经过后端数据库或日志记录。'
                : 'Pasted proxy URIs, Clash YAML, and Sing-Box JSON configs are validated and serialized locally in your browser with zero backend storage.'}
            </p>
          </div>

          <div className="p-4 rounded-lg border border-neo-border dark:border-neo-borderDark bg-neo-canvas/50 dark:bg-neo-canvasDark/50 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-neo-foreground dark:text-white">
              <Cpu className="w-4 h-4 text-sky-500" />
              <h3>{isZh ? '9 种协议与 6 大客户端格式' : '9 Protocols & 6 Client Formats'}</h3>
            </div>
            <p className="text-xs md:text-sm text-neo-muted dark:text-neo-mutedLight leading-relaxed">
              {isZh
                ? '原生支持 VLESS Reality、Hysteria2 等现代协议，自动为不支持旧协议的内核（如 Clash Premium、Loon）过滤不兼容节点。'
                : 'Full support for modern protocols like VLESS Reality and Hysteria2, with automatic incompatible-node filtering for legacy kernels.'}
            </p>
          </div>

          <div className="p-4 rounded-lg border border-neo-border dark:border-neo-borderDark bg-neo-canvas/50 dark:bg-neo-canvasDark/50 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-neo-foreground dark:text-white">
              <ArrowRightLeft className="w-4 h-4 text-violet-500" />
              <h3>{isZh ? '双向互转与规则组生成' : 'Bidirectional Conversion'}</h3>
            </div>
            <p className="text-xs md:text-sm text-neo-muted dark:text-neo-mutedLight leading-relaxed">
              {isZh
                ? '既可将节点链接生成完整分流配置（含 DNS 与策略组），也可将现有 Clash YAML 或 Sing-Box JSON 反向提取为标准分享链接。'
                : 'Generate complete client configs with DNS and routing groups from links, or extract shareable URI links back from Clash YAML and Sing-Box JSON.'}
            </p>
          </div>
        </div>

        {/* Semantic HTML Comparison Table for High GEO Citability */}
        <div className="space-y-3">
          <h3 className="text-base md:text-lg font-semibold text-neo-foreground dark:text-white">
            {isZh ? '客户端内核与协议支持对比表' : 'Output Kernel & Protocol Compatibility Matrix'}
          </h3>
          <div className="overflow-x-auto rounded-lg border border-neo-border dark:border-neo-borderDark">
            <table className="w-full text-left text-xs md:text-sm border-collapse">
              <thead>
                <tr className="border-b border-neo-border dark:border-neo-borderDark bg-neo-canvas/70 dark:bg-neo-canvasDark/70 text-neo-foreground dark:text-white">
                  <th scope="col" className="py-2.5 px-3 font-semibold">{isZh ? '输出格式 / 内核' : 'Output Format'}</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold">{isZh ? '文件后缀' : 'Ext'}</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold">{isZh ? '支持协议' : 'Supported Protocols'}</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold">{isZh ? '不兼容 / 自动过滤' : 'Filtered / Unsupported'}</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold">{isZh ? '适用平台' : 'Platforms'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neo-border dark:divide-neo-borderDark text-neo-muted dark:text-neo-mutedLight">
                {GEO_PROTOCOL_COMPATIBILITY.map((row) => (
                  <tr key={row.format} className="hover:bg-neo-canvas/40 dark:hover:bg-neo-canvasDark/40 transition-colors">
                    <td className="py-2.5 px-3 font-medium text-neo-foreground dark:text-white whitespace-nowrap">
                      {row.format}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs whitespace-nowrap">{row.extension}</td>
                    <td className="py-2.5 px-3">{row.supported.join(', ')}</td>
                    <td className="py-2.5 px-3">
                      {row.unsupported.length > 0
                        ? row.unsupported.join(', ')
                        : isZh
                          ? '无（全部 9 种均支持）'
                          : 'None (All 9 supported)'}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">{row.platforms}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Quick FAQ & Internal Crawl Links */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-neo-border dark:border-neo-borderDark text-xs md:text-sm text-neo-muted dark:text-neo-mutedLight">
          <p>
            {isZh
              ? '需要查看详细分步指南、常见问题或下载各平台客户端？'
              : 'Looking for step-by-step setup guides, troubleshooting FAQs, or client downloads?'}
          </p>
          <div className="flex flex-wrap items-center gap-4 font-medium">
            <Link
              href={`${basePath}/about`}
              className="text-neo-foreground dark:text-white hover:underline underline-offset-4"
            >
              {isZh ? '阅读协议文档与 FAQ →' : 'Protocol Docs & FAQ →'}
            </Link>
            <Link
              href={`${basePath}/resources`}
              className="text-neo-foreground dark:text-white hover:underline underline-offset-4"
            >
              {isZh ? '下载代理客户端 →' : 'Download Proxy Clients →'}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
