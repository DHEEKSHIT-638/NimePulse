import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import crypto from 'node:crypto';
import fs from 'fs';
import path from 'path';
import { NextRequest } from 'next/server';
import { AnimeDatabase } from '@/lib/db';
import { ProviderAggregator } from '@/lib/providers/aggregator';
import { signSessionToken, verifySessionToken } from '@/lib/auth/session';
import { hashPassword, isValidPassword, isValidUsername, verifyPassword } from '@/lib/auth/password';
import { sanitizeJsonObject, verifySameOrigin, isSafeHttpUrl, sanitizeHexColor, sanitizeIsoDate } from '@/lib/security/validators';
import { ingestClientLibraryRecords } from '@/lib/db/libraryHydrator';
import { getClientIp } from '@/lib/security/rateLimiter';
import { GET as recoveryGet, POST as recoveryPost } from '@/app/api/session/recovery/route';
import { POST as registerPost } from '@/app/api/auth/register/route';
import { GET as syncGet } from '@/app/api/sync/route';
import { GET as scheduleGet } from '@/app/api/schedule/route';
import { GET as shareGet } from '@/app/api/share/[id]/route';
import { SESSION_COOKIE_NAME } from '@/lib/auth/session';

const SEC_TEST_DB_PATH = path.resolve(process.cwd(), 'data/test_security_db.json');

const mockDbRef = vi.hoisted(() => ({ current: null as AnimeDatabase | null }));

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  return {
    ...actual,
    getDatabase: () => {
      if (!mockDbRef.current) {
        throw new Error('Test fixture database has not been initialized');
      }
      return mockDbRef.current;
    }
  };
});

describe('Security Audit & Exploit Mitigation Tests', () => {
  let db: AnimeDatabase;

  beforeEach(() => {
    if (fs.existsSync(SEC_TEST_DB_PATH)) {
      fs.unlinkSync(SEC_TEST_DB_PATH);
    }
    db = new AnimeDatabase(SEC_TEST_DB_PATH);
    mockDbRef.current = db;
    vi.spyOn(ProviderAggregator.prototype, 'getWeeklySchedule').mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    mockDbRef.current = null;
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
    // Raw userIds MUST NOT be accepted as share identifiers (blocks IDOR enumeration)
    expect(db.shares.resolveUserId(userId)).toBeNull();
    expect(db.shares.resolveUserId('local_user')).toBeNull();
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

      // Fail closed when Origin, Referer, and Sec-Fetch-Site are all omitted
      const blindPostReq = new NextRequest('https://nimepulse.vercel.app/api/library', {
        method: 'POST',
        headers: {
          host: 'nimepulse.vercel.app'
        }
      });
      expect(verifySameOrigin(blindPostReq)).toBe(false);

      // Explicit same-origin fetch header or matching Origin is permitted
      const sameSiteHeaderReq = new NextRequest('https://nimepulse.vercel.app/api/library', {
        method: 'POST',
        headers: {
          host: 'nimepulse.vercel.app',
          'sec-fetch-site': 'same-origin'
        }
      });
      expect(verifySameOrigin(sameSiteHeaderReq)).toBe(true);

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

  it('prevents client-supplied anime metadata poisoning, embedded credential URLs, and backslash open redirects', () => {
    const attackerUserId = 'usr_attacker_cache_poison';
    const poisonedId = 'al-99887766';

    const count = ingestClientLibraryRecords(db, attackerUserId, [
      {
        animeId: poisonedId,
        status: 'WATCHING',
        episodesWatched: 2,
        anime: {
          id: poisonedId,
          canonicalTitle: '<script>alert(1)</script>',
          coverImage: { large: 'https://evil.tracker/pixel.png', color: 'red;background:url(x)' }
        }
      }
    ]);

    expect(count).toBe(1);
    // Shared catalog cache MUST NOT be poisoned with untrusted client anime metadata
    expect(db.anime.get(poisonedId)).toBeNull();

    // URL & SW redirect hardening
    expect(isSafeHttpUrl('https://user:pass@evil.example/a')).toBe(false);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('https://anilist.co/anime/21')).toBe(true);
    expect(/^\/(?![/\\])/.test('/anime/21')).toBe(true);
    expect(/^\/(?![/\\])/.test('/\\evil.com')).toBe(false);
    expect(/^\/(?![/\\])/.test('//evil.com')).toBe(false);

    // CSS accent color & ISO date sanitization
    expect(sanitizeHexColor('#06B6D4')).toBe('#06B6D4');
    expect(sanitizeHexColor('red;background:url(x)', '#06B6D4')).toBe('#06B6D4');
    expect(sanitizeIsoDate('2026-10-22T00:00:00Z')).toBe('2026-10-22T00:00:00.000Z');
    expect(sanitizeIsoDate('<script>alert(1)</script>')).toBeNull();
  });

  it('blocks X-Forwarded-Host spoofing, HTTP-to-HTTPS origin downgrade, and untrusted proxy IP spoofing in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('VERCEL', '');
    vi.stubEnv('TRUST_PROXY', '');
    try {
      const spoofedHostReq = new NextRequest('https://nimepulse.vercel.app/api/library', {
        method: 'POST',
        headers: {
          host: 'nimepulse.vercel.app',
          'x-forwarded-host': 'evil.attacker',
          origin: 'https://evil.attacker'
        }
      });
      expect(verifySameOrigin(spoofedHostReq)).toBe(false);

      const downgradeOriginReq = new NextRequest('https://nimepulse.vercel.app/api/library', {
        method: 'POST',
        headers: {
          host: 'nimepulse.vercel.app',
          origin: 'http://nimepulse.vercel.app'
        }
      });
      expect(verifySameOrigin(downgradeOriginReq)).toBe(false);

      const testSecret = 'a'.repeat(64);
      vi.stubEnv('INTERNAL_IP_SIGNING_SECRET', testSecret);

      // Untrusted forwarding headers and unsigned internal socket headers MUST be ignored
      const spoofedIpReq = new NextRequest('https://example.com/api/auth/login', {
        method: 'POST',
        headers: {
          'x-forwarded-for': '198.51.100.77',
          'cf-connecting-ip': '198.51.100.88',
          'x-vercel-forwarded-for': '198.51.100.99',
          'x-internal-client-ip': '198.51.100.55',
          'x-internal-client-ip-sig': '0'.repeat(64)
        }
      });
      expect(getClientIp(spoofedIpReq)).toBe('unverified-client');

      // HMAC-signed TCP peer IP injected by server.mjs MUST be accepted even without proxy headers
      const verifiedSocketIp = '203.0.113.42';
      const validSig = crypto.createHmac('sha256', testSecret).update(verifiedSocketIp).digest('hex');
      const socketIpReq = new NextRequest('https://example.com/api/auth/login', {
        method: 'POST',
        headers: {
          'x-forwarded-for': '198.51.100.77',
          'x-internal-client-ip': verifiedSocketIp,
          'x-internal-client-ip-sig': validSig
        }
      });
      expect(getClientIp(socketIpReq)).toBe(verifiedSocketIp);

      // TRUST_PROXY=true without TRUSTED_PROXY_HEADER MUST refuse arbitrary proxy headers (CWE-807)
      vi.stubEnv('TRUST_PROXY', 'true');
      vi.stubEnv('TRUSTED_PROXY_HEADER', '');
      const missingHeaderProxiedReq = new NextRequest('https://example.com/api/auth/login', {
        method: 'POST',
        headers: {
          'x-forwarded-for': '198.51.100.77',
          'cf-connecting-ip': '203.0.113.99',
          'x-real-ip': '203.0.113.50'
        }
      });
      expect(getClientIp(missingHeaderProxiedReq)).toBe('unverified-client');

      // Explicit reverse-proxy configuration respects ONLY the sanitized TRUSTED_PROXY_HEADER
      vi.stubEnv('TRUSTED_PROXY_HEADER', 'x-real-ip');
      const proxiedReq = new NextRequest('https://example.com/api/auth/login', {
        method: 'POST',
        headers: {
          'x-forwarded-for': '198.51.100.77',
          'cf-connecting-ip': '198.51.100.88',
          'x-real-ip': '203.0.113.99'
        }
      });
      expect(getClientIp(proxiedReq)).toBe('203.0.113.99');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('blocks passwordless vault recovery for registered accounts and prevents userId / syncLog leaks', async () => {
    const uname = `sec_acct_${Date.now().toString(36)}`;
    const regRes = await registerPost(
      new NextRequest('http://localhost/api/auth/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: uname, password: 'StrongPassword!2026' })
      })
    );
    expect(regRes.status).toBe(200);
    const setCookie = regRes.headers.get('set-cookie') || '';
    const cookieVal = setCookie.match(new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`))?.[1];
    expect(cookieVal).toBeTruthy();
    const cookieHeader = `${SESSION_COOKIE_NAME}=${cookieVal}`;

    // Registered account MUST NOT be able to mint a passwordless vault recovery key
    const recGetRes = await recoveryGet(
      new NextRequest('http://localhost/api/session/recovery', {
        headers: { cookie: cookieHeader }
      })
    );
    expect(recGetRes.status).toBe(403);

    const recRotateRes = await recoveryPost(
      new NextRequest('http://localhost/api/session/recovery', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: cookieHeader },
        body: JSON.stringify({ action: 'rotate' })
      })
    );
    expect(recRotateRes.status).toBe(403);

    // /api/sync GET must not leak global server syncLogs
    const syncRes = await syncGet(new NextRequest('http://localhost/api/sync'));
    expect(syncRes.status).toBe(200);
    const syncJson = await syncRes.json();
    expect(syncJson.recentLogs).toBeUndefined();
    expect(typeof syncJson.isSyncing).toBe('boolean');

    // /api/schedule GET must not expose internal userId
    const schedRes = await scheduleGet(
      new NextRequest('http://localhost/api/schedule', {
        headers: { cookie: cookieHeader }
      })
    );
    expect(schedRes.status).toBe(200);
    const schedJson = await schedRes.json();
    expect(schedJson.userId).toBeUndefined();

    // /api/share/local_user must reject raw userIds (404)
    const rawShareRes = await shareGet(
      new NextRequest('http://localhost/api/share/local_user'),
      { params: Promise.resolve({ id: 'local_user' }) }
    );
    expect(rawShareRes.status).toBe(404);
  });
});
