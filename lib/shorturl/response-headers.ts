import type { FormatType } from '@/lib/core/interfaces';

export function getResponseHeadersForFormat(
  format: FormatType,
  filenamePrefix = 'clashconverter'
): Record<string, string> {
  switch (format) {
    case 'sing-box':
      return {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `inline; filename="${filenamePrefix}-singbox.json"`,
      };
    case 'loon':
      return {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `inline; filename="${filenamePrefix}-loon.conf"`,
      };
    case 'quantumultx':
      return {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `inline; filename="${filenamePrefix}-quantumultx.conf"`,
      };
    case 'surfboard':
      return {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `inline; filename="${filenamePrefix}-surfboard.conf"`,
      };
    case 'txt':
      return {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `inline; filename="${filenamePrefix}-proxies.txt"`,
      };
    case 'clash-meta':
    case 'clash-premium':
    default:
      return {
        'Content-Type': 'text/yaml; charset=utf-8',
        'Content-Disposition': `inline; filename="${filenamePrefix}.yaml"`,
      };
  }
}
