import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

export const SESSION_COOKIE_NAME = 'chrono_session_id';

/**
 * Extracts or generates an anonymous user ID from the incoming request.
 * Allows multi-user isolation on public deployments without requiring registration.
 */
export function getOrCreateUserId(request: NextRequest): { userId: string; isNew: boolean } {
  // 1. Check custom header (useful for API clients/tests)
  const headerUserId = request.headers.get('x-user-id');
  if (headerUserId && headerUserId.trim().length > 0) {
    return { userId: headerUserId.trim(), isNew: false };
  }

  // 2. Check session cookie
  const cookieUserId = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (cookieUserId && cookieUserId.trim().length > 0) {
    return { userId: cookieUserId.trim(), isNew: false };
  }

  // 3. Generate a new anonymous user UUID
  const newUserId = `usr_${crypto.randomUUID()}`;
  return { userId: newUserId, isNew: true };
}

/**
 * Attaches the session cookie to a response if the user ID is newly created.
 */
export function attachSessionCookie(response: NextResponse, userId: string): NextResponse {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: userId,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365 * 2 // 2 years persistence
  });
  return response;
}
