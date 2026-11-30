import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { isSafeIdentifier } from '../security/validators';

export const SESSION_COOKIE_NAME = 'chrono_session_id';

/**
 * Extracts or generates an anonymous user ID from the incoming HTTP-only cookie.
 * Allows `x-user-id` override only during automated test execution (`NODE_ENV === 'test'`).
 */
export function getOrCreateUserId(request: NextRequest): { userId: string; isNew: boolean } {
  if (process.env.NODE_ENV === 'test') {
    const headerUserId = request.headers.get('x-user-id');
    if (isSafeIdentifier(headerUserId)) {
      return { userId: headerUserId.trim(), isNew: false };
    }
  }

  // 1. Check validated session cookie
  const cookieUserId = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (isSafeIdentifier(cookieUserId)) {
    return { userId: cookieUserId.trim(), isNew: false };
  }

  // 2. Generate a new cryptographically random anonymous user UUID
  const newUserId = `usr_${crypto.randomUUID()}`;
  return { userId: newUserId, isNew: true };
}

/**
 * Attaches the session cookie to a response if the user ID is newly created.
 */
export function attachSessionCookie(
  response: NextResponse,
  userId: string,
  request?: NextRequest
): NextResponse {
  const forwardedProto = request?.headers.get('x-forwarded-proto');
  const isHttpsRequest =
    forwardedProto === 'https' ||
    request?.nextUrl?.protocol === 'https:' ||
    process.env.VERCEL === '1' ||
    process.env.COOKIE_SECURE === 'true';

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: userId,
    httpOnly: true,
    secure: Boolean(isHttpsRequest),
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365 * 2 // 2 years persistence
  });
  return response;
}
