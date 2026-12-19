import { shortKeySchema, RESERVED_SHORT_KEYS } from './types';

const BASE62_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const DEFAULT_SHORT_KEY_LENGTH = 7;

/**
 * Generate a cryptographically secure random Base62 short key (7 chars by default, matching CareyWang/MyUrls)
 */
export function generateRandomShortKey(length: number = DEFAULT_SHORT_KEY_LENGTH): string {
  for (let attempt = 0; attempt < 8; attempt++) {
    const randomBytes = new Uint8Array(length);
    crypto.getRandomValues(randomBytes);

    let result = '';
    for (let i = 0; i < length; i++) {
      result += BASE62_ALPHABET[randomBytes[i] % BASE62_ALPHABET.length];
    }

    if (!RESERVED_SHORT_KEYS.has(result.toLowerCase())) {
      return result;
    }
  }

  // Fallback should never be hit unless length is tiny
  return `s${Date.now().toString(36).slice(-6)}`;
}

/**
 * Validate a user-supplied custom shortKey
 */
export function validateCustomShortKey(key: string): { valid: boolean; normalized?: string; error?: string } {
  const parsed = shortKeySchema.safeParse(key);
  if (!parsed.success) {
    return {
      valid: false,
      error: parsed.error.issues[0]?.message || 'Invalid custom short key',
    };
  }

  return {
    valid: true,
    normalized: parsed.data,
  };
}
