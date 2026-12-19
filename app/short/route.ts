/**
 * Root `/short` alias for 100% path-level compatibility with CareyWang/MyUrls clients (like sub-web / sub-web-modify)
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export { POST, OPTIONS } from '@/app/api/short/route';
