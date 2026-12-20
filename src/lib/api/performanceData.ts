import type { OverviewPerformance } from '@/types/api';
import type { RecentPerformance } from '@/types/domain';
import { GAME_MODES } from '@/domain/modes';
import { ARCHIVE_MONTH, hasRatings } from '@/domain/ratingPages';
import {
  isCount,
  isObject,
  isTimestamp,
  validRecord
} from '@/domain/validation';

// Completed years predate streaks. Only their ratings are returned to clients.
export function validHistoricalPerformance(
  data: unknown
): data is Omit<RecentPerformance, 'winStreaks'> {
  if (
    !isObject(data) ||
    !isTimestamp(data.timestamp) ||
    !hasRatings(data.ratings) ||
    (data.hasOlderArchives !== undefined &&
      typeof data.hasOlderArchives !== 'boolean')
  )
    return false;

  const periods = data.periods;

  return (
    isObject(periods) &&
    ['7', '30', '90', '365'].every(period => {
      const stats = periods[period];

      return (
        isObject(stats) &&
        GAME_MODES.every(mode => {
          const entry = stats[mode];

          return isObject(entry) && validRecord(entry.record);
        })
      );
    })
  );
}

export function validPerformance(data: unknown): data is RecentPerformance {
  if (!validHistoricalPerformance(data) || !('winStreaks' in data))
    return false;

  const streaks = data.winStreaks;

  return (
    isObject(streaks) &&
    GAME_MODES.every(mode => {
      const streak = streaks[mode];

      if (!isObject(streak) || !isCount(streak.current)) return false;

      return streak.current === 0
        ? streak.since === null
        : isTimestamp(streak.since);
    })
  );
}

export function parseOverviewPerformance(data: unknown): OverviewPerformance {
  if (!validPerformance(data)) throw new Error('Invalid recent performance');

  const saved = 'saved' in data ? data.saved : [];

  if (
    !Array.isArray(saved) ||
    !saved.every(
      page =>
        isObject(page) &&
        typeof page.before === 'string' &&
        ARCHIVE_MONTH.test(page.before) &&
        hasRatings(page.ratings)
    )
  )
    throw new Error('Invalid saved rating history');

  return { ...data, saved };
}
