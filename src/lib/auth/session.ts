import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { isSafeIdentifier } from '../security/validators';

export const SESSION_COOKIE_NAME = 'chrono_session_id';

let cachedSessionSecret: string | null = null;

function cleanSecret(val: string | undefined): string {
  return (val || '').trim().replace(/^['"]+|['"]+$/g, '').trim();
}

function getSessionSecret(): string {
  const envSecret = cleanSecret(process.env.AUTH_SECRET);
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }

  if (cachedSessionSecret) return cachedSessionSecret;

  // In serverless environments (e.g. Vercel), derive a deterministic, high-entropy signing key
  // from shared Upstash/KV credentials when AUTH_SECRET isn't set so sessions survive across lambdas.
  const sharedKvSecret = cleanSecret(
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN
  );
  if (sharedKvSecret.length >= 16) {
    cachedSessionSecret = crypto
      .createHmac('sha256', sharedKvSecret)
      .update('nimepulse:session:hmac:v1')
      .digest('hex');
    return cachedSessionSecret;
  }

  const secretPath =
    process.env.VERCEL === '1'
      ? path.join(os.tmpdir(), '.nimepulse_session_secret')
      : path.resolve(process.cwd(), 'data/.session_secret');

  try {
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, 'utf-8').trim();
      if (existing.length >= 32) {
        cachedSessionSecret = existing;
        return cachedSessionSecret;
      }
    }
    const dir = path.dirname(secretPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { encoding: 'utf-8', mode: 0o600 });
    cachedSessionSecret = generated;
    return generated;
  } catch {
    cachedSessionSecret = crypto.randomBytes(32).toString('hex');
    return cachedSessionSecret;
  }
}

export function signSessionToken(userId: string): string {
  const hmac = crypto
    .createHmac('sha256', getSessionSecret())
    .update(userId)
    .digest('base64url');
  return `${userId}.${hmac}`;
}

export function verifySessionToken(rawCookie: string | undefined | null): string | null {
  if (!rawCookie || typeof rawCookie !== 'string') return null;
  const trimmed = rawCookie.trim();
  const dotIdx = trimmed.indexOf('.');
  if (dotIdx <= 0) return null;

  const userId = trimmed.slice(0, dotIdx);
  const providedSig = trimmed.slice(dotIdx + 1);
  if (!isSafeIdentifier(userId) || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(userId)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf-8');
  const b = Buffer.from(expectedSig, 'utf-8');
  if (a.length !== b.length) return null;

  return crypto.timingSafeEqual(a, b) ? userId : null;
}

/**
 * Extracts and cryptographically verifies the user ID from the incoming HTTP-only cookie.
 * Unsigned or tampered cookies are rejected to prevent session forgery / IDOR via share IDs.
 * Allows `x-user-id` override strictly during automated test execution (`NODE_ENV === 'test' && !VERCEL`).
 */
export function getOrCreateUserId(request: NextRequest): { userId: string; isNew: boolean } {
  if (process.env.NODE_ENV === 'test' && process.env.VERCEL !== '1') {
    const headerUserId = request.headers.get('x-user-id');
    if (isSafeIdentifier(headerUserId)) {
      return { userId: headerUserId.trim(), isNew: false };
    }
  }

  const rawCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const verifiedUserId = verifySessionToken(rawCookie);
  if (verifiedUserId) {
    return { userId: verifiedUserId, isNew: false };
  }

  // Generate a new cryptographically random anonymous user UUID
  const newUserId = `usr_${crypto.randomUUID()}`;
  return { userId: newUserId, isNew: true };
}

function isHttpsCookieContext(request?: NextRequest): boolean {
  const forwardedProto = request?.headers.get('x-forwarded-proto');
  return Boolean(
    forwardedProto === 'https' ||
      request?.nextUrl?.protocol === 'https:' ||
      process.env.VERCEL === '1' ||
      process.env.COOKIE_SECURE === 'true'
  );
}

/**
 * Attaches an HMAC-signed, HttpOnly session cookie to the response.
 */
export function attachSessionCookie(
  response: NextResponse,
  userId: string,
  request?: NextRequest
): NextResponse {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: signSessionToken(userId),
    httpOnly: true,
    secure: isHttpsCookieContext(request),
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365 * 2 // 2 years persistence
  });
  return response;
}

export function clearSessionCookie(
  response: NextResponse,
  request?: NextRequest
): NextResponse {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    secure: isHttpsCookieContext(request),
    sameSite: 'lax',
    path: '/',
    maxAge: 0
  });
  return response;
}
