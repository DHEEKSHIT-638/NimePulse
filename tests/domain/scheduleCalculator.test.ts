import { describe, it, expect } from 'vitest';
import {
  calculateCountdown,
  calculateProgress,
  deriveScheduleState
} from '@/lib/domain/scheduleCalculator';
import { AnimeWork } from '@/lib/types/anime';

describe('Schedule Calculator & Honest State Derivation', () => {
  it('calculates countdown accurately for future airing timestamps', () => {
    const now = 1000000;
    // 2 days, 3 hours, 15 minutes, 30 seconds = 172800 + 10800 + 900 + 30 = 184530s
    const target = now + 184530;

    const countdown = calculateCountdown(target, now);
    expect(countdown.isOverdue).toBe(false);
    expect(countdown.days).toBe(2);
    expect(countdown.hours).toBe(3);
    expect(countdown.minutes).toBe(15);
    expect(countdown.seconds).toBe(30);
    expect(countdown.formattedString).toBe('2d 3h 15m');
  });

  it('detects overdue / airing now state instead of negative countdown numbers', () => {
    const now = 1000000;
    const target = now - 1800; // 30 minutes in the past

    const countdown = calculateCountdown(target, now);
    expect(countdown.isOverdue).toBe(true);
    expect(countdown.days).toBe(0);
    expect(countdown.hours).toBe(0);
    expect(countdown.minutes).toBe(0);
    expect(countdown.seconds).toBe(0);
    expect(countdown.formattedString).toBe('Airing Now / Verifying');
  });

  it('calculates progress accurately when total episode count is confirmed', () => {
    const progress = calculateProgress(4, 12, 5);
    expect(progress.isComplete).toBe(false);
    expect(progress.progressPercent).toBe(33);
    expect(progress.displayText).toBe('4 / 12 eps');
    expect(progress.remainingEpisodes).toBe(8);
    expect(progress.behindAiredCount).toBe(1); // 5 aired, 4 watched = 1 behind
  });

  it('handles unannounced episode count honestly without fabricating a total', () => {
    const progress = calculateProgress(50, null, 52);
    expect(progress.isComplete).toBe(false);
    expect(progress.progressPercent).toBe(0);
    expect(progress.displayText).toBe('50 / ? eps');
    expect(progress.remainingEpisodes).toBeNull();
    expect(progress.isTotalUnannounced).toBe(true);
    expect(progress.remainingText).toBe('Total unannounced');
  });

  it('detects completed status when watched matches total', () => {
    const progress = calculateProgress(24, 24, 24);
    expect(progress.isComplete).toBe(true);
    expect(progress.progressPercent).toBe(100);
    expect(progress.remainingEpisodes).toBe(0);
  });

  it('derives honest schedule state from anime work attributes', () => {
    const now = 1000000;

    const mockWork: Partial<AnimeWork> = {
      status: 'RELEASING',
      nextEpisode: {
        episodeNumber: 4,
        airingAtUnix: now + 3600,
        certainty: 'CONFIRMED'
      }
    };

    const state = deriveScheduleState(mockWork as AnimeWork, now);
    expect(state.code).toBe('CONFIRMED_UPCOMING');
    expect(state.badgeText).toBe('Episode 4 in 1h 0m');

    const finishedWork: Partial<AnimeWork> = {
      status: 'FINISHED',
      nextEpisode: null
    };
    const finishedState = deriveScheduleState(finishedWork as AnimeWork, now);
    expect(finishedState.code).toBe('CONCLUDED');
    expect(finishedState.badgeText).toBe('Series Concluded');
  });
});
