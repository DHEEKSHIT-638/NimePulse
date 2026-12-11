import { NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';
import { getStorageMode } from '@/lib/db/cloudStore';
import { safeErrorMessage } from '@/lib/security/validators';
import { APP_RELEASE } from '@/lib/version';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = getDatabase();
    return NextResponse.json(
      {
        status: 'ok',
        app: 'NimePulse',
        version: APP_RELEASE.version,
        versionCode: APP_RELEASE.versionCode,
        environment: process.env.VERCEL === '1' ? 'vercel-serverless' : process.env.NODE_ENV || 'production',
        storageMode: getStorageMode(),
        cachedAnimeCount: db.anime.getAll().length,
        timestamp: new Date().toISOString()
      },
      {
        headers: {
          'Cache-Control': 'no-store'
        }
      }
    );
  } catch (err) {
    return NextResponse.json(
      { status: 'error', message: safeErrorMessage(err, 'Health check failed') },
      { status: 500 }
    );
  }
}
