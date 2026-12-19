import { gzipSync, gunzipSync } from 'node:zlib';

/**
 * Compress UTF-8 string with Gzip and encode as Base64 for compact KV storage
 */
export function compressStringGzipBase64(text: string): string {
  const compressed = gzipSync(Buffer.from(text, 'utf-8'), { level: 6 });
  return compressed.toString('base64');
}

/**
 * Decompress Gzip+Base64 string back to UTF-8 text
 */
export function decompressStringGzipBase64(b64: string): string {
  const buffer = Buffer.from(b64, 'base64');
  return gunzipSync(buffer).toString('utf-8');
}
