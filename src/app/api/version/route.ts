import { NextResponse } from 'next/server';
import { APP_RELEASE } from '@/lib/version';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(APP_RELEASE, {
    headers: {
      'Cache-Control': 'no-store, max-age=0'
    }
  });
}
