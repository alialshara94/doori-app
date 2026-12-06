import { randomBytes } from 'node:crypto';

/**
 * URL-safe alphabet without look-alike characters (0/O, 1/l/I), so a token
 * can still be read aloud or typed if a QR scan fails.
 */
export const TOKEN_ALPHABET = '23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
export const TOKEN_LENGTH = 12;

/**
 * Cryptographically random token (never sequential). Uses rejection sampling
 * so every character is equally likely.
 */
export function generateToken(length: number = TOKEN_LENGTH): string {
  if (length < 10) {
    throw new Error('Order tokens must be at least 10 characters');
  }
  const n = TOKEN_ALPHABET.length;
  const limit = 256 - (256 % n);
  let out = '';
  while (out.length < length) {
    for (const byte of randomBytes(length * 2)) {
      if (byte < limit) {
        out += TOKEN_ALPHABET[byte % n];
        if (out.length === length) break;
      }
    }
  }
  return out;
}

const TOKEN_PATTERN = new RegExp(`^[${TOKEN_ALPHABET}]{10,32}$`);

export function isValidToken(value: unknown): value is string {
  return typeof value === 'string' && TOKEN_PATTERN.test(value);
}
