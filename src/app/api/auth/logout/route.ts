import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/auth/session';
import { verifySameOrigin } from '@/lib/security/validators';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: 'Cross-origin request blocked' }, { status: 403 });
  }

  const res = NextResponse.json(
    { success: true },
    { headers: { 'Cache-Control': 'private, no-store' } }
  );
  return clearSessionCookie(res, request);
}
