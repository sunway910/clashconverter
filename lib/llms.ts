/**
 * Centralized GEO / llms.txt content generator
 * Follows the llmstxt.org specification evaluated by seo-skills/geo-audit-skill (/geo:llmstxt)
 */

export const GEO_PROTOCOL_COMPATIBILITY = [
  {
    format: 'Clash Meta (Mihomo)',
    extension: '.yaml',
    supported: ['SS', 'SSR', 'VMess', 'VLESS', 'Trojan', 'Hysteria', 'Hysteria2', 'HTTP', 'SOCKS5'],
    unsupported: [],
    platforms: 'Windows, macOS, Linux, Android',
  },
  {
    format: 'Clash Premium',
    extension: '.yaml',
    supported: ['SS', 'SSR', 'VMess', 'Trojan', 'HTTP', 'SOCKS5'],
    unsupported: ['VLESS', 'Hysteria', 'Hysteria2'],
    platforms: 'Windows, macOS, Linux, Android (Legacy)',
  },
  {
    format: 'Sing-Box',
    extension: '.json',
    supported: ['SS', 'SSR (converted to SS)', 'VMess', 'VLESS', 'Trojan', 'Hysteria', 'Hysteria2', 'HTTP', 'SOCKS5'],
    unsupported: [],
    platforms: 'Windows, macOS, Linux, Android, iOS, Apple TV',
  },
  {
    format: 'Loon',
    extension: '.conf',
    supported: ['SS', 'SSR', 'VMess', 'Trojan'],
    unsupported: ['VLESS', 'Hysteria', 'Hysteria2', 'HTTP', 'SOCKS5'],
    platforms: 'iOS, iPadOS, macOS (Apple Silicon)',
  },
  {
    format: 'QuantumultX',
    extension: '.conf',
    supported: ['SS', 'SSR', 'VMess', 'Trojan', 'HTTP', 'SOCKS5'],
    unsupported: ['VLESS', 'Hysteria', 'Hysteria2'],
    platforms: 'iOS, iPadOS, tvOS',
  },
  {
    format: 'Surfboard',
    extension: '.conf',
    supported: ['SS', 'VMess', 'Trojan', 'Hysteria2', 'HTTP', 'SOCKS5'],
    unsupported: ['SSR', 'VLESS', 'Hysteria (v1)'],
    platforms: 'Android (Surge-compatible)',
  },
] as const;

export function generateLlmsTxt(siteUrl = 'https://clashconverter.com'): string {
  return `# ClashConverter

> ClashConverter is an open-source, privacy-first, client-side proxy configuration converter that transforms proxy links (SS, SSR, VMess, VLESS, Trojan, Hysteria, Hysteria2, HTTP, SOCKS5) and subscription URLs into Clash Meta (Mihomo) YAML, Clash Premium YAML, Sing-Box JSON, Loon, QuantumultX, and Surfboard configuration files directly in the browser without uploading credentials to any server.

All proxy parsing, validation, and configuration generation run locally in JavaScript/TypeScript inside the user's web browser. Both English (\`/en\`) and Simplified Chinese (\`/zh\`) interfaces are available.

## Core Tools & Pages

- [ClashConverter Online Tool (English)](${siteUrl}/en): Interactive browser-based converter supporting bidirectional conversion between proxy URI links, Clash YAML, Sing-Box JSON, Loon, QuantumultX, and Surfboard formats.
- [ClashConverter 在线转换工具 (中文)](${siteUrl}/zh): 纯前端隐私安全的代理链接与 Clash Meta、Sing-Box、Loon、QuantumultX、Surfboard 配置双向转换工具。
- [Documentation, Supported Protocols & FAQ](${siteUrl}/en/about): Detailed specification of all 9 supported proxy protocols, output kernel compatibility matrix, step-by-step usage guide, and troubleshooting FAQs.
- [使用指南、协议支持矩阵与常见问题 (中文)](${siteUrl}/zh/about): 9 种代理协议详解、各客户端内核兼容性对比表以及常见问题解答。
- [Proxy Clients & Deployment Resources](${siteUrl}/en/resources): Curated download links for Clash Verge Rev, Clash Party (Mihomo), Sing-Box, Loon, Shadowrocket, V2RayNG, FlClash, server deployment scripts, and connectivity probe tools.
- [代理客户端下载与节点部署资源 (中文)](${siteUrl}/zh/resources): 主流代理客户端下载、一键部署脚本与连通性测试工具汇总。

## Technical Reference

- [Full Technical Context for LLMs](${siteUrl}/llms-full.txt): Complete single-file Markdown specification covering supported URI schemes, kernel protocol compatibility matrix, privacy architecture, and FAQs.
- [Open Source Repository](https://github.com/sunway910/clashconverter): Source code, TypeScript protocol adapters, Zod validators, and integration test suites on GitHub.

## Optional

- [XML Sitemap](${siteUrl}/sitemap.xml): Complete list of localized canonical URLs and alternate language mappings.
- [Robots Policy](${siteUrl}/robots.txt): Crawler directives explicitly allowing search and AI answer engines.
`;
}

export function generateLlmsFullTxt(siteUrl = 'https://clashconverter.com'): string {
  const matrixRows = GEO_PROTOCOL_COMPATIBILITY.map(
    (row) =>
      `| ${row.format} | \`${row.extension}\` | ${row.supported.join(', ')} | ${
        row.unsupported.length > 0 ? row.unsupported.join(', ') : 'None (All 9 supported)'
      } | ${row.platforms} |`
  ).join('\n');

  return `# ClashConverter — Complete Technical & Product Reference

> ClashConverter (${siteUrl}) is a free, open-source, pure client-side proxy configuration converter built with Next.js and TypeScript. It converts between shareable proxy URI links and ready-to-use client configurations for Clash Meta (Mihomo), Clash Premium, Sing-Box, Loon, QuantumultX, and Surfboard without storing or transmitting user proxy credentials to a backend database.

## 1. Key Facts & Entity Summary

- **Product Name**: ClashConverter
- **Primary URL**: ${siteUrl}/en (English), ${siteUrl}/zh (Simplified Chinese)
- **Source Code**: https://github.com/sunway910/clashconverter
- **License**: Open Source (MIT)
- **Category**: Network Configuration Utility / WebApplication
- **Pricing**: Free ($0 USD, no registration or account required)
- **Privacy Architecture**: 100% client-side conversion for direct paste inputs (links, YAML, JSON). Node credentials, UUIDs, passwords, and server addresses are parsed and serialized in browser memory.

## 2. Supported Proxy Protocols (9 Protocols)

ClashConverter validates all parsed nodes with strict TypeScript discriminated unions and Zod schemas:

1. **Shadowsocks (SS)**: \`ss://base64(method:password)@server:port#name\` — Supports AEAD ciphers (aes-128-gcm, aes-256-gcm, chacha20-ietf-poly1305, 2022-blake3-*), v2ray-plugin, and obfs.
2. **ShadowsocksR (SSR)**: \`ssr://base64(server:port:protocol:method:obfs:password_base64/?params)\` — Supports custom protocol and obfuscation parameters.
3. **VMess**: \`vmess://base64(json)\` — Supports TCP, WebSocket (WS), HTTP/2, gRPC, TLS, SNI, and alterId configurations used by V2Ray/Xray.
4. **VLESS**: \`vless://uuid@server:port?encryption=none&security=tls&type=ws#name\` — Supports XTLS Vision (\`xtls-rprx-vision\`), REALITY (\`pbk\`, \`sid\`, \`fp\`), WebSocket, gRPC, and uTLS fingerprints.
5. **Trojan**: \`trojan://password@server:port?security=tls&sni=example.com#name\` — Supports TLS, WebSocket, gRPC, and ALPN negotiation.
6. **Hysteria (v1)**: \`hysteria://server:port?protocol=udp&auth=str&peer=sni&upmbps=100&downmbps=100#name\` — QUIC-based protocol using \`auth\` string and bandwidth parameters.
7. **Hysteria2**: \`hysteria2://password@server:port/?sni=example.com&obfs=salamander#name\` (and \`hy2://\`) — Modern QUIC proxy protocol with Salamander obfuscation and port hopping support.
8. **HTTP / HTTPS**: \`http://user:pass@server:port#name\` or \`https://user:pass@server:port#name\` — Standard HTTP/TLS proxy with optional Basic authentication.
9. **SOCKS5**: \`socks5://user:pass@server:port#name\` — Standard SOCKS5 proxy with optional username/password authentication.

## 3. Output Format & Kernel Compatibility Matrix

| Output Format | File Extension | Supported Protocols | Filtered / Unsupported Protocols | Target Platforms |
| --- | --- | --- | --- | --- |
${matrixRows}

## 4. Bidirectional Conversion Capabilities

ClashConverter supports converting in both directions:
- **Links / Subscription to Client Config**: Paste one or multiple proxy URI links (one per line) or a subscription URL to generate a complete configuration file including DNS rules, proxy groups (\`select\`, \`url-test\`), and routing rule sets (e.g., ACL4SSR / GeoIP / GeoSite rules).
- **Client Config to Shareable Links**: Paste an existing Clash YAML or Sing-Box JSON configuration and switch output to **Proxy Links** (\`txt\`) to extract every outbound node back into standard shareable URI links (\`ss://\`, \`vmess://\`, \`vless://\`, \`trojan://\`, \`hysteria2://\`, etc.).

## 5. Step-by-Step Usage

1. **Select Input Format**: Choose \`Proxy Links\`, \`Subscribe URL\`, \`Clash Meta\`, \`Clash Premium\`, or \`Sing-Box\` on the left panel.
2. **Paste Nodes or Config**: Paste your proxy links (one per line) or full YAML/JSON file. Invalid or unsupported lines are automatically flagged without crashing the batch.
3. **Choose Output Target**: Select \`Clash Meta (Mihomo)\`, \`Clash Premium\`, \`Sing-Box\`, \`Loon\`, \`QuantumultX\`, \`Surfboard\`, or \`Proxy Links\` on the right panel. Incompatible protocols for legacy kernels (such as VLESS on Clash Premium or Loon) are automatically filtered out with a clear notification count.
4. **Copy or Download**: Preview the syntax-highlighted output in the CodeMirror editor, copy to clipboard with one click, or download the timestamped \`.yaml\`, \`.json\`, \`.conf\`, or \`.txt\` file.

## 6. Frequently Asked Questions (Direct Citations)

### Is ClashConverter safe for private proxy credentials?
Yes. ClashConverter is built as a client-side static web application. When converting proxy links, Clash YAML, or Sing-Box JSON, all parsing and generation happen inside your browser's JavaScript runtime. Your proxy server IPs, ports, UUIDs, and passwords are never stored in any database or logged on a backend server.

### What is the difference between Clash Meta (Mihomo) and Clash Premium?
Clash Meta (officially renamed Mihomo) is an actively maintained open-source Clash kernel that supports modern censorship-resistant protocols including VLESS (with XTLS-Reality), Hysteria, and Hysteria2. Clash Premium was the closed-source kernel archived in late 2023 and only supports older protocols (SS, SSR, VMess, Trojan, HTTP, SOCKS5). New users should choose Clash Meta (Mihomo) with clients such as Clash Verge Rev, Clash Party, FlClash, or Clash Meta for Android.

### Which proxy clients work with ClashConverter outputs?
- **Clash Meta YAML**: Clash Verge Rev, Clash Party (Mihomo Party), FlClash, Clash Nyanpasu, Clash Meta for Android, ClashMi, Stash.
- **Sing-Box JSON**: Official Sing-Box apps (iOS, macOS, Android, Windows, Linux), SFA (Sing-Box for Android), SFI (Sing-Box for iOS), Nekoray/NekoBox.
- **Loon (.conf)**: Loon for iOS, iPadOS, and macOS.
- **QuantumultX (.conf)**: Quantumult X for iOS, iPadOS, and Apple TV.
- **Surfboard (.conf)**: Surfboard for Android and Surge-compatible clients.

## 7. Primary Site Navigation

- English Converter: ${siteUrl}/en
- Chinese Converter: ${siteUrl}/zh
- English Documentation & FAQ: ${siteUrl}/en/about
- Chinese Documentation & FAQ: ${siteUrl}/zh/about
- English Client Downloads & Scripts: ${siteUrl}/en/resources
- Chinese Client Downloads & Scripts: ${siteUrl}/zh/resources
`;
}
