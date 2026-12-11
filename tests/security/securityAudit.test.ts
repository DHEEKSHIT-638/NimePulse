import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';
import { AnimeDatabase } from '@/lib/db';
import { signSessionToken, verifySessionToken } from '@/lib/auth/session';
import { hashPassword, isValidPassword, isValidUsername, verifyPassword } from '@/lib/auth/password';
import { sanitizeJsonObject, verifySameOrigin } from '@/lib/security/validators';
import { getClientIp } from '@/lib/security/rateLimiter';

const SEC_TEST_DB_PATH = path.resolve(process.cwd(), 'data/test_security_db.json');

describe('Security Audit & Exploit Mitigation Tests', () => {
  let db: AnimeDatabase;

  beforeEach(() => {
    if (fs.existsSync(SEC_TEST_DB_PATH)) {
      fs.unlinkSync(SEC_TEST_DB_PATH);
    }
    db = new AnimeDatabase(SEC_TEST_DB_PATH);
  });

  afterEach(() => {
    if (fs.existsSync(SEC_TEST_DB_PATH)) {
      fs.unlinkSync(SEC_TEST_DB_PATH);
    }
  });

  it('rejects unsigned or tampered session cookies to block IDOR / session forgery', () => {
    const validUserId = 'usr_victim_123456';
    const signed = signSessionToken(validUserId);
    expect(verifySessionToken(signed)).toBe(validUserId);

    // Unsigned raw userId (old vulnerability) MUST be rejected
    expect(verifySessionToken(validUserId)).toBeNull();
    expect(verifySessionToken('local_user')).toBeNull();

    // Tampered payload or signature MUST be rejected
    const [, sig] = signed.split('.');
    expect(verifySessionToken(`usr_attacker_999.${sig}`)).toBeNull();
    expect(verifySessionToken(`${validUserId}.tamperedSig`)).toBeNull();
  });

  it('separates public shareId from internal userId so sharing never leaks session identity', () => {
    const userId = 'usr_private_owner_abc';
    db.library.upsert({
      id: 'track-1',
      userId,
      animeId: 'al-195516',
      status: 'WATCHING',
      episodesWatched: 3,
      userScore: 9,
      notes: 'Secret private note',
      startedAt: null,
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    const shareId = db.shares.getOrCreateShareId(userId);
    expect(shareId.startsWith('shr_')).toBe(true);
    expect(shareId).not.toContain(userId);
    expect(db.shares.resolveUserId(shareId)).toBe(userId);
  });

  it('strips prototype-pollution keys and blocks unsafe identifiers in database repositories', () => {
    const maliciousJson = JSON.parse(
      '{"__proto__":{"polluted":true},"constructor":{"bad":1},"nested":{"prototype":"x","safe":"ok"}}'
    );
    const cleaned = sanitizeJsonObject(maliciousJson) as Record<string, unknown>;
    expect(Object.prototype.hasOwnProperty.call(cleaned, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(cleaned, 'constructor')).toBe(false);
    expect((cleaned.nested as Record<string, unknown>).safe).toBe('ok');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    expect(db.anime.get('__proto__')).toBeNull();
    expect(db.anime.get('constructor')).toBeNull();
    expect(db.library.get('__proto__', 'al-195516')).toBeNull();
    expect(db.library.delete('constructor', 'al-195516')).toBe(false);
  });

  it('hashes passwords with unique scrypt salts and verifies constant-time', () => {
    const hash1 = hashPassword('StrongPass!2026');
    const hash2 = hashPassword('StrongPass!2026');
    expect(hash1).not.toBe(hash2);
    expect(verifyPassword('StrongPass!2026', hash1)).toBe(true);
    expect(verifyPassword('WrongPass!2026', hash1)).toBe(false);
    expect(verifyPassword('StrongPass!2026', 'malformed')).toBe(false);

    expect(isValidUsername('valid_user99')).toBe(true);
    expect(isValidUsername('__proto__')).toBe(false);
    expect(isValidUsername('admin')).toBe(false);
    expect(isValidPassword('short')).toBe(false);
    expect(isValidPassword('sufficient_length_123')).toBe(true);
  });

  it('merges guest library and search history cleanly into registered account', () => {
    const guestId = 'usr_guest_001';
    const accountId = 'usr_account_001';

    db.library.upsert({
      id: 'g-1',
      userId: guestId,
      animeId: 'al-21',
      status: 'WATCHING',
      episodesWatched: 1120,
      userScore: 10,
      notes: 'Keep progress',
      startedAt: null,
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    db.history.set(guestId, ['Overgeared', 'Frieren']);

    db.accounts.create({
      userId: accountId,
      username: 'tester_zero',
      usernameLower: 'tester_zero',
      passwordHash: hashPassword('TestPass123!'),
      shareId: 'shr_test_001',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    const merged = db.accounts.mergeGuestIntoAccount(guestId, accountId);
    expect(merged).toBe(1);
    expect(db.library.get(accountId, 'al-21')?.episodesWatched).toBe(1120);
    expect(db.history.get(accountId)).toEqual(['Overgeared', 'Frieren']);
  });

  it('rejects malformed client IP headers and enforces same-origin validation in non-test mode', () => {
    const req = new NextRequest('https://nimepulse.vercel.app/api/library', {
      method: 'POST',
      headers: {
        host: 'nimepulse.vercel.app',
        origin: 'https://evil-attacker.example',
        'x-forwarded-for': 'not-an-ip-injection<script>'
      }
    });

    expect(getClientIp(req)).toBe('127.0.0.1');

    vi.stubEnv('NODE_ENV', 'production');
    try {
      expect(verifySameOrigin(req)).toBe(false);
      const sameOriginReq = new NextRequest('https://nimepulse.vercel.app/api/library', {
        method: 'POST',
        headers: {
          host: 'nimepulse.vercel.app',
          origin: 'https://nimepulse.vercel.app'
        }
      });
      expect(verifySameOrigin(sameOriginReq)).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
