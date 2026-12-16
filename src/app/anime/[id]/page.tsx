import { cache } from 'react';
import type { Metadata } from 'next';
import { getDatabase } from '@/lib/db';
import { getProviderAggregator } from '@/lib/providers/aggregator';
import { isValidAnimeId } from '@/lib/security/validators';
import { AnimeDetailClient } from '@/components/anime/AnimeDetailClient';
import { resolveDisplayTitle } from '@/lib/domain/titleResolver';
import { reconcileAnimeAiringState } from '@/lib/domain/airingStatus';
import { getSiteUrl, safeJsonLd } from '@/lib/seo/siteUrl';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

const loadInitialAnime = cache(async (id: string) => {
  if (!isValidAnimeId(id)) return null;
  const db = getDatabase();
  const cached = db.anime.get(id);
  if (cached) return reconcileAnimeAiringState(cached);
  try {
    const aggregator = getProviderAggregator();
    // Hits Upstash Redis in ~20ms if warm; bound cold SSR fallback to 350ms so navigation never stalls
    const fetched = await Promise.race([
      aggregator.getById(id),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 350))
    ]);
    return fetched ? reconcileAnimeAiringState(fetched) : null;
  } catch {
    return null;
  }
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const anime = await loadInitialAnime(id);
  if (!anime) {
    return {
      title: 'Series Details',
      description: 'Anime release schedule, broadcast countdowns, and episode reliability intelligence on NimePulse.'
    };
  }

  const title = resolveDisplayTitle(anime, 'english');
  const rawDesc = anime.synopsis || `${title} live broadcast schedule, episode certainty status, and countdown on NimePulse.`;
  const description = rawDesc.replace(/\s+/g, ' ').trim().slice(0, 160);
  const imageUrl = anime.bannerImage || anime.coverImage?.extraLarge || anime.coverImage?.large || '/logo-icon.png';
  const canonicalUrl = `${getSiteUrl()}/anime/${encodeURIComponent(id)}`;

  return {
    title: `${title} Release Schedule & Episode Countdown`,
    description,
    keywords: [
      title,
      anime.titles.romaji,
      `${title} release date`,
      `${title} next episode`,
      `${title} episode schedule`,
      ...anime.genres.slice(0, 4)
    ].filter(Boolean),
    alternates: {
      canonical: canonicalUrl
    },
    openGraph: {
      title: `${title} — NimePulse`,
      description,
      url: canonicalUrl,
      type: 'website',
      images: [{ url: imageUrl, alt: title }]
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} — NimePulse`,
      description,
      images: [imageUrl]
    }
  };
}

export default async function AnimeDetailPage({ params }: PageProps) {
  const { id } = await params;
  const db = getDatabase();
  const initialAnime = await loadInitialAnime(id);
  const initialEpisodes = initialAnime ? db.episodes.getByAnime(id) : [];

  const structuredData = initialAnime
    ? {
        '@context': 'https://schema.org',
        '@type': initialAnime.format === 'MOVIE' ? 'Movie' : 'TVSeries',
        name: resolveDisplayTitle(initialAnime, 'english'),
        alternateName: initialAnime.titles.romaji || undefined,
        description: (initialAnime.synopsis || '').replace(/\s+/g, ' ').trim().slice(0, 300) || undefined,
        image: initialAnime.coverImage?.extraLarge || initialAnime.coverImage?.large || undefined,
        genre: initialAnime.genres,
        numberOfEpisodes: initialAnime.episodesAnnounced || undefined,
        url: `${getSiteUrl()}/anime/${encodeURIComponent(id)}`
      }
    : null;

  return (
    <>
      {structuredData && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(structuredData) }}
        />
      )}
      <AnimeDetailClient
        animeId={id}
        initialAnime={initialAnime}
        initialEpisodes={initialEpisodes}
      />
    </>
  );
}
