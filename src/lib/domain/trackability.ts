import { AiringStatus } from '../types/anime';

/**
 * Finished or cancelled series have already concluded airing and do not need
 * live broadcast countdown tracking buttons.
 */
export function isTrackableAnime(status?: AiringStatus | null): boolean {
  return status !== 'FINISHED' && status !== 'CANCELLED';
}
