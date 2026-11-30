import type { MetadataRoute } from 'next';
import { getDatabase } from '@/lib/db';
import { getSiteUrl } from '@/lib/seo/siteUrl';

export const dynamic = 'force-dynamic';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getSiteUrl();
  const now = new Date();

  const coreRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: now,
      changeFrequency: 'hourly',
      priority: 1.0
    },
    {
      url: `${baseUrl}/schedule`,
      lastModified: now,
      changeFrequency: 'hourly',
      priority: 0.95
    },
    {
      url: `${baseUrl}/explore`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.9
    },
    {
      url: `${baseUrl}/library`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.5
    }
  ];

  try {
    const db = getDatabase();
    const cachedAnime = db.anime
      .getAll()
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
      .slice(0, 250);

    const animeRoutes: MetadataRoute.Sitemap = cachedAnime.map((work) => ({
      url: `${baseUrl}/anime/${encodeURIComponent(work.id)}`,
      lastModified: work.updatedAt ? new Date(work.updatedAt) : now,
      changeFrequency: work.status === 'RELEASING' ? 'hourly' : 'weekly',
      priority: work.status === 'RELEASING' ? 0.85 : 0.7
    }));

    return [...coreRoutes, ...animeRoutes];
  } catch {
    return coreRoutes;
  }
}
