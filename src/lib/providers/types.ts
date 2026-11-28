import { AnimeWork, EpisodeItem } from '../types/anime';

export interface ProviderSearchOptions {
  query: string;
  limit?: number;
  format?: string;
  season?: string;
  year?: number;
  bypassCache?: boolean;
}

export interface ProviderScheduleOptions {
  startUnix: number; // UTC seconds
  endUnix: number;   // UTC seconds
  bypassCache?: boolean;
}

export type ExploreCategory = 'trending' | 'airing_now' | 'popular' | 'top_rated' | 'upcoming';

export interface ProviderExploreOptions {
  category: ExploreCategory;
  genre?: string;
  format?: string;
  season?: string;
  seasonYear?: number;
  page?: number;
  limit?: number;
  bypassCache?: boolean;
}

export interface AnimeProvider {
  name: 'anilist' | 'kitsu' | 'mock';
  search(options: ProviderSearchOptions): Promise<AnimeWork[]>;
  getById(id: string, bypassCache?: boolean): Promise<AnimeWork | null>;
  getEpisodes(animeId: string, bypassCache?: boolean): Promise<EpisodeItem[]>;
  getAiringSchedule(options: ProviderScheduleOptions): Promise<AnimeWork[]>;
  getSeasonal(season: string, year: number): Promise<AnimeWork[]>;
  getExplore?(options: ProviderExploreOptions): Promise<AnimeWork[]>;
}
