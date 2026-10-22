import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/db';

export async function GET() {
  const db = getDatabase();
  const settings = db.settings.get('local_user');
  return NextResponse.json({ settings });
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const db = getDatabase();
    const updated = db.settings.update('local_user', body);
    return NextResponse.json({ success: true, settings: updated });
  } catch (error: any) {
    console.error('[API /api/settings] PATCH Error:', error);
    return NextResponse.json(
      { error: 'Failed to update settings', message: error.message },
      { status: 500 }
    );
  }
}
