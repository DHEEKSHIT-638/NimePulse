import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as registerPost } from '@/app/api/auth/register/route';
import { POST as loginPost } from '@/app/api/auth/login/route';
import { GET as meGet } from '@/app/api/auth/me/route';
import { GET as libraryGet } from '@/app/api/library/route';
import { resetRateLimitsForTests } from '@/lib/security/rateLimiter';
import { SESSION_COOKIE_NAME } from '@/lib/auth/session';
import { MOCK_ANIME_CATALOG } from '@/lib/providers/mockCatalog';

function makeSameOriginPost(url: string, body: unknown, cookie?: string) {
  const headers = new Headers({
    'content-type': 'application/json',
    origin: 'http://localhost',
    host: 'localhost'
  });
  if (cookie) headers.set('cookie', cookie);
  return new NextRequest(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body)
  });
}

describe('Account Persistence, Login Errors, and Full Library Hydration', () => {
  beforeEach(() => {
    resetRateLimitsForTests();
  });

  it('returns ACCOUNT_NOT_FOUND when username does not exist and INVALID_PASSWORD when password mismatches', async () => {
    const missingRes = await loginPost(
      makeSameOriginPost('http://localhost/api/auth/login', {
        username: `ghost_${Date.now().toString(36)}`,
        password: 'ValidPassword123'
      })
    );
    expect(missingRes.status).toBe(404);
    const missingBody = await missingRes.json();
    expect(missingBody.code).toBe('ACCOUNT_NOT_FOUND');

    const uname = `test_acc_${Date.now().toString(36)}`;
    const regRes = await registerPost(
      makeSameOriginPost('http://localhost/api/auth/register', {
        username: uname,
        password: 'RightPassword123'
      })
    );
    expect(regRes.status).toBe(200);

    const wrongPassRes = await loginPost(
      makeSameOriginPost('http://localhost/api/auth/login', {
        username: uname,
        password: 'WrongPassword123'
      })
    );
    expect(wrongPassRes.status).toBe(401);
    const wrongBody = await wrongPassRes.json();
    expect(wrongBody.code).toBe('INVALID_PASSWORD');
  });

  it('persists session cookie across reload and hydrates all 6 merged client anime records', async () => {
    const uname = `six_pack_${Date.now().toString(36)}`;
    const sampleAnime = MOCK_ANIME_CATALOG.slice(0, 4);
    const clientLibrary = [
      ...sampleAnime.map((a) => ({
        id: `tr-${a.id}`,
        userId: 'guest',
        animeId: a.id,
        status: 'WATCHING',
        episodesWatched: 1,
        userScore: null,
        notes: '',
        startedAt: null,
        completedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        anime: a
      })),
      // Also verify records pointing to synthetic/un-cached IDs remain intact instead of dropping
      {
        id: 'tr-extra-1',
        userId: 'guest',
        animeId: 'al-999110',
        status: 'WATCHING',
        episodesWatched: 0,
        userScore: null,
        notes: '',
        startedAt: null,
        completedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        anime: {
          ...sampleAnime[0],
          id: 'al-999110',
          canonicalTitle: 'Overgeared'
        }
      },
      {
        id: 'tr-extra-2',
        userId: 'guest',
        animeId: 'al-999111',
        status: 'WATCHING',
        episodesWatched: 0,
        userScore: null,
        notes: '',
        startedAt: null,
        completedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        anime: {
          ...sampleAnime[0],
          id: 'al-999111',
          canonicalTitle: 'Mission: Yozakura Family Season 2 Part 2'
        }
      }
    ];

    const regRes = await registerPost(
      makeSameOriginPost('http://localhost/api/auth/register', {
        username: uname,
        password: 'StrongPassword123',
        mergeGuest: true,
        clientLibrary
      })
    );
    expect(regRes.status).toBe(200);
    const regData = await regRes.json();
    expect(regData.library).toHaveLength(6);
    expect(regData.library.every((r: { anime?: unknown }) => Boolean(r.anime))).toBe(true);

    // Extract session cookie set on registration/login and simulate page reload hitting /api/auth/me + /api/library
    const setCookie = regRes.headers.get('set-cookie') || '';
    const match = setCookie.match(new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`));
    expect(match?.[1]).toBeTruthy();
    const cookieHeader = `${SESSION_COOKIE_NAME}=${match![1]}`;

    const meReq = new NextRequest('http://localhost/api/auth/me', {
      headers: { cookie: cookieHeader }
    });
    const meRes = await meGet(meReq);
    const meData = await meRes.json();
    expect(meData.authenticated).toBe(true);
    expect(meData.user?.username).toBe(uname);
    expect(meData.trackedCount).toBe(6);

    const libReq = new NextRequest('http://localhost/api/library', {
      headers: { cookie: cookieHeader }
    });
    const libRes = await libraryGet(libReq);
    const libData = await libRes.json();
    expect(libData.library).toHaveLength(6);
    expect(libData.library.every((r: { anime?: unknown }) => Boolean(r.anime))).toBe(true);
  });
});
