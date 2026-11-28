import { AnimeWork, EpisodeItem } from '../types/anime';

const MAX_SYNTHETIC_EPISODE_COUNT = 250;

/**
 * Checks whether an episode list contains stale local mock placeholders (e.g. 'ep1'..'ep5')
 * or is incomplete compared to the anime's announced count or next episode number.
 */
export function isIncompleteEpisodeList(
  episodes: EpisodeItem[],
  anime: Pick<AnimeWork, 'episodesAnnounced' | 'nextEpisode' | 'status'>
): boolean {
  if (!episodes || episodes.length === 0) {
    return Boolean(anime.episodesAnnounced && anime.episodesAnnounced > 0) || Boolean(anime.nextEpisode);
  }

  // Detect stale mock entries whose provenance externalId is synthetic 'ep1'..'ep5'
  const hasMockIds = episodes.some((ep) => /^ep\d+$/.test(ep.provenance?.externalId || ''));
  if (hasMockIds && anime.episodesAnnounced && episodes.length < anime.episodesAnnounced) {
    return true;
  }

  if (anime.episodesAnnounced && anime.episodesAnnounced > 0) {
    const expectedMin = Math.min(anime.episodesAnnounced, MAX_SYNTHETIC_EPISODE_COUNT);
    if (episodes.length < expectedMin) return true;
  }

  if (anime.nextEpisode?.episodeNumber) {
    const hasNext = episodes.some((ep) => ep.episodeNumber === anime.nextEpisode!.episodeNumber);
    if (!hasNext) return true;
  }

  return false;
}

/**
 * Ensures every anime with an announced episode count (or active airing schedule)
 * has a complete, ordered list of episodes with accurate `isAired` flags and honest
 * provenance so finished anime never show "unannounced" and releasing seasons never
 * skip intermediate or remaining announced episodes.
 */
export function reconcileEpisodes(
  anime: Pick<
    AnimeWork,
    'id' | 'status' | 'episodesAnnounced' | 'latestAiredEpisode' | 'nextEpisode' | 'provenance'
  >,
  rawEpisodes: EpisodeItem[],
  streamingTitles?: Map<number, string>,
  nowUnix: number = Math.floor(Date.now() / 1000)
): EpisodeItem[] {
  const byNumber = new Map<number, EpisodeItem>();

  for (const ep of rawEpisodes) {
    if (!ep || ep.episodeNumber <= 0) continue;
    const existing = byNumber.get(ep.episodeNumber);
    const epIsMock = /^ep\d+$/.test(ep.provenance?.externalId || '');
    const existingIsMock = existing ? /^ep\d+$/.test(existing.provenance?.externalId || '') : false;

    if (
      !existing ||
      (existingIsMock && !epIsMock) ||
      (!existing.airingAtUnix && ep.airingAtUnix)
    ) {
      byNumber.set(ep.episodeNumber, ep);
    }
  }

  // Ensure nextEpisode from anime metadata is always represented
  if (anime.nextEpisode?.episodeNumber) {
    const nextNum = anime.nextEpisode.episodeNumber;
    const cur = byNumber.get(nextNum);
    if (!cur || !cur.airingAtUnix) {
      byNumber.set(nextNum, {
        id: cur?.id || `ep-${anime.id.replace(/^al-/, '')}-${nextNum}`,
        animeId: anime.id,
        episodeNumber: nextNum,
        title: cur?.title || streamingTitles?.get(nextNum) || `Episode ${nextNum}`,
        airDateUtc: new Date(anime.nextEpisode.airingAtUnix * 1000).toISOString(),
        airingAtUnix: anime.nextEpisode.airingAtUnix,
        isAired: anime.nextEpisode.airingAtUnix <= nowUnix,
        isSpecial: false,
        provenance: {
          source: anime.provenance?.source || 'anilist',
          externalId: cur?.provenance?.externalId || `next-${nextNum}`,
          retrievedAt: new Date().toISOString(),
          lastVerifiedAt: new Date().toISOString(),
          confidence: anime.nextEpisode.certainty || 'CONFIRMED'
        }
      });
    }
  }

  const maxKnown = Math.max(
    0,
    ...Array.from(byNumber.keys()),
    anime.nextEpisode?.episodeNumber || 0
  );

  // Fill 1..targetTotal cleanly when a finite total (<= 250) or gap exists
  let targetTotal = 0;
  if (anime.episodesAnnounced && anime.episodesAnnounced > 0) {
    targetTotal = Math.min(anime.episodesAnnounced, MAX_SYNTHETIC_EPISODE_COUNT);
  } else if (maxKnown > 0 && maxKnown <= MAX_SYNTHETIC_EPISODE_COUNT) {
    targetTotal = maxKnown;
  }

  const verifiedAt = new Date().toISOString();
  const cleanId = anime.id.replace(/^al-/, '');
  const nextEpNum = anime.nextEpisode?.episodeNumber ?? null;

  if (targetTotal > 0) {
    for (let num = 1; num <= targetTotal; num++) {
      const existing = byNumber.get(num);
      const streamTitle = streamingTitles?.get(num);

      if (existing) {
        const computedIsAired =
          anime.status === 'FINISHED' ||
          (existing.airingAtUnix !== null
            ? existing.airingAtUnix <= nowUnix
            : nextEpNum !== null
            ? num < nextEpNum
            : Boolean(anime.latestAiredEpisode && num <= anime.latestAiredEpisode));

        const hasGenericTitle = !existing.title || /^Episode \d+$/i.test(existing.title.trim());

        byNumber.set(num, {
          ...existing,
          title: hasGenericTitle && streamTitle ? streamTitle : existing.title || `Episode ${num}`,
          isAired: computedIsAired
        });
      } else {
        const inferredAired =
          anime.status === 'FINISHED' ||
          (nextEpNum !== null && num < nextEpNum) ||
          Boolean(anime.latestAiredEpisode && num <= anime.latestAiredEpisode);

        byNumber.set(num, {
          id: `ep-${cleanId}-${num}`,
          animeId: anime.id,
          episodeNumber: num,
          title: streamTitle || `Episode ${num}`,
          airDateUtc: null,
          airingAtUnix: null,
          isAired: inferredAired,
          isSpecial: false,
          provenance: {
            source: anime.provenance?.source || 'anilist',
            externalId: `synth-${cleanId}-${num}`,
            retrievedAt: verifiedAt,
            lastVerifiedAt: verifiedAt,
            confidence: inferredAired ? 'REPORTED' : 'UNANNOUNCED'
          }
        });
      }
    }
  }

  return Array.from(byNumber.values()).sort((a, b) => a.episodeNumber - b.episodeNumber);
}
