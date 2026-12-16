import crypto from 'crypto';

const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,24}$/;
const FORBIDDEN_USERNAMES = new Set([
  'admin',
  'root',
  'system',
  '__proto__',
  'constructor',
  'prototype',
  'local_user',
  'undefined',
  'null'
]);

export function normalizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim();
}

export function isValidUsername(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!USERNAME_RE.test(trimmed)) return false;
  return !FORBIDDEN_USERNAMES.has(trimmed.toLowerCase());
}

export function isValidPassword(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  return raw.length >= 8 && raw.length <= 128;
}

/**
 * Hashes a user password with a unique 16-byte cryptographic salt using Node scrypt.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

/**
 * Precomputed scrypt hash for constant-time timing parity when an account lookup misses.
 */
export const DUMMY_SCRYPT_HASH =
  'scrypt$00112233445566778899aabbccddeeff$' + '00'.repeat(64);

/**
 * Constant-time password verification against a stored scrypt hash.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;

  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;

  try {
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, expectedBuf.length, {
      N: 16384,
      r: 8,
      p: 1
    });
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}
