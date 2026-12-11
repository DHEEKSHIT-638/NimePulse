import type { Metadata } from 'next';
import { getDatabase } from '@/lib/db';
import { isSafeIdentifier } from '@/lib/security/validators';
import { ShareLibraryClient } from '@/components/share/ShareLibraryClient';

export const dynamic = 'force-dynamic';

interface SharePageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: SharePageProps): Promise<Metadata> {
  const { id } = await params;
  if (!isSafeIdentifier(id)) {
    return {
      title: 'Shared Library',
      robots: { index: false, follow: false }
    };
  }

  const db = getDatabase();
  const targetUserId = await db.resolveShareFromCloud(id);
  const records = targetUserId ? db.library.getAll(targetUserId) : [];
  const firstCover =
    records.find((r) => r.anime?.coverImage?.extraLarge || r.anime?.coverImage?.large)?.anime
      ?.coverImage?.extraLarge || '/logo-icon.png';

  return {
    title: `Shared Anime Library (${records.length} Series)`,
    description: `Browse a curated watchlist of ${records.length} anime series with live release countdowns on NimePulse.`,
    robots: { index: false, follow: false },
    openGraph: {
      title: `Curated Anime Library (${records.length} Series) — NimePulse`,
      description: `Inspect ${records.length} tracked anime series and release schedules on NimePulse.`,
      images: [{ url: firstCover, alt: 'Shared Anime Library' }]
    }
  };
}

export default async function SharedLibraryPage({ params }: SharePageProps) {
  const { id } = await params;
  return <ShareLibraryClient userId={id} />;
}
