import { AnimeWork } from '../types/anime';

export interface CountdownResult {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalSecondsRemaining: number;
  isOverdue: boolean;
  formattedString: string;
}

export interface ProgressResult {
  episodesWatched: number;
  episodesAnnounced: number | null;
  episodesAired: number;
  progressPercent: number;
  isComplete: boolean;
  isTotalUnannounced: boolean;
  remainingEpisodes: number | null;
  remainingText: string;
  displayText: string;
  behindAiredCount: number;
}

export interface ScheduleStateResult {
  code:
    | 'CONFIRMED_UPCOMING'
    | 'AIRING_NOW'
    | 'OVERDUE_VERIFYING'
    | 'UNKNOWN_SCHEDULE'
    | 'CONCLUDED'
    | 'HIATUS'
    | 'NOT_YET_RELEASED';
  badgeText: string;
  badgeVariant: 'cyan' | 'emerald' | 'amber' | 'indigo' | 'slate' | 'rose';
  isAiringActive: boolean;
}

export function calculateCountdown(airingAtUnix: number, nowUnix?: number): CountdownResult {
  const current = nowUnix ?? Math.floor(Date.now() / 1000);
  const diffSec = airingAtUnix - current;

  if (diffSec <= 0) {
    return {
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalSecondsRemaining: 0,
      isOverdue: true,
      formattedString: 'Airing Now / Verifying'
    };
  }

  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;

  let formattedString = '';
  if (days > 0) {
    formattedString = `${days}d ${hours}h ${minutes}m`;
  } else if (hours > 0) {
    formattedString = `${hours}h ${minutes}m`;
  } else {
    formattedString = `${minutes}m ${seconds}s`;
  }

  return {
    days,
    hours,
    minutes,
    seconds,
    totalSecondsRemaining: diffSec,
    isOverdue: false,
    formattedString
  };
}

export function calculateProgress(
  episodesWatched: number,
  episodesAnnounced: number | null,
  episodesAired: number = 0
): ProgressResult {
  const behindAiredCount = Math.max(0, episodesAired - episodesWatched);

  if (episodesAnnounced === null || episodesAnnounced === 0) {
    return {
      episodesWatched,
      episodesAnnounced: null,
      episodesAired,
      progressPercent: 0,
      isComplete: false,
      isTotalUnannounced: true,
      remainingEpisodes: null,
      remainingText: 'Total unannounced',
      displayText: `${episodesWatched} / ? eps`,
      behindAiredCount
    };
  }

  const progressPercent = Math.min(100, Math.round((episodesWatched / episodesAnnounced) * 100));
  const remainingEpisodes = Math.max(0, episodesAnnounced - episodesWatched);
  const isComplete = episodesWatched >= episodesAnnounced;

  return {
    episodesWatched,
    episodesAnnounced,
    episodesAired,
    progressPercent,
    isComplete,
    isTotalUnannounced: false,
    remainingEpisodes,
    remainingText: isComplete ? 'Completed' : `${remainingEpisodes} remaining`,
    displayText: `${episodesWatched} / ${episodesAnnounced} eps`,
    behindAiredCount
  };
}

export function deriveScheduleState(work: AnimeWork, nowUnix?: number): ScheduleStateResult {
  const current = nowUnix ?? Math.floor(Date.now() / 1000);

  if (work.status === 'FINISHED') {
    return {
      code: 'CONCLUDED',
      badgeText: 'Series Concluded',
      badgeVariant: 'indigo',
      isAiringActive: false
    };
  }

  if (work.status === 'HIATUS') {
    return {
      code: 'HIATUS',
      badgeText: 'On Hiatus',
      badgeVariant: 'amber',
      isAiringActive: false
    };
  }

  if (work.nextEpisode) {
    const cd = calculateCountdown(work.nextEpisode.airingAtUnix, current);
    if (cd.isOverdue) {
      return {
        code: 'OVERDUE_VERIFYING',
        badgeText: `Ep ${work.nextEpisode.episodeNumber} Airing / Verifying`,
        badgeVariant: 'amber',
        isAiringActive: true
      };
    }

    return {
      code: 'CONFIRMED_UPCOMING',
      badgeText: `Episode ${work.nextEpisode.episodeNumber} in ${cd.formattedString}`,
      badgeVariant: 'cyan',
      isAiringActive: true
    };
  }

  if (work.status === 'NOT_YET_RELEASED') {
    return {
      code: 'NOT_YET_RELEASED',
      badgeText: 'Announced Season',
      badgeVariant: 'slate',
      isAiringActive: false
    };
  }

  return {
    code: 'UNKNOWN_SCHEDULE',
    badgeText: 'Schedule TBD',
    badgeVariant: 'slate',
    isAiringActive: false
  };
}
