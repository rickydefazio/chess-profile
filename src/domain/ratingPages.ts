import { DateTime } from 'luxon';
import type {
  RatingHistory,
  RatingPage,
  RecentPerformance
} from '@/types/domain';
import { isObject, isTimestamp } from './validation';
import { GAME_MODES } from './modes';
import { dailyRatings } from './ratings';

export const ARCHIVE_MONTH = /^20\d{2}-(0[1-9]|1[0-2])$/;

export function hasRatings(ratings: unknown): ratings is RatingHistory {
  if (!isObject(ratings)) return false;

  return GAME_MODES.every(mode => {
    const points = ratings[mode];

    return (
      Array.isArray(points) &&
      points.every(
        point => isTimestamp(point?.time) && Number.isFinite(point?.rating)
      )
    );
  });
}

// Save the twelve completed months already fetched for the recent summary.
// As each month leaves the rolling window, it can be read from this same page.
export function archiveRecentYear(
  recent: RecentPerformance,
  cached: RatingPage[]
) {
  const now = DateTime.fromSeconds(recent.timestamp, { zone: 'utc' });
  const end = now.startOf('month');
  const start = end.minus({ years: 1 });

  // Around leap years the rolling summary may contain only 11 full months.
  if (now.minus({ days: 365 }).startOf('month') > start) return;

  const cutoff = start.toFormat('yyyy-MM');
  const before = end.toFormat('yyyy-MM');

  if (
    cached.some(
      page =>
        ARCHIVE_MONTH.test(page.before) &&
        page.before > cutoff &&
        page.before <= before &&
        hasRatings(page.ratings)
    )
  )
    return;

  const ratings = { ...recent.ratings };

  for (const mode of GAME_MODES) {
    ratings[mode] = dailyRatings(
      ratings[mode].filter(point => point.time < end.toSeconds())
    );
  }

  return { before, ratings };
}

// Each archive covers twelve months ending just before its document ID.
// The recent cutoff moves monthly, so older cached years can overlap newer ones.
export default function resolveRatingPages(
  timestamp: number,
  since: string | undefined,
  cached: RatingPage[]
): RatingPage[] {
  const available = cached
    .filter(page => ARCHIVE_MONTH.test(page.before) && hasRatings(page.ratings))
    .sort((a, b) => a.before.localeCompare(b.before));
  const history: RatingPage[] = [];
  let cursor = DateTime.fromSeconds(timestamp, { zone: 'utc' })
    .minus({ days: 365 })
    .startOf('month');

  // Before the join month is known, send only the saved part of the
  // timeline. The client will fill gaps back to the actual join month.
  if (!since && !available.length) return [];

  const startMonth = since
    ? DateTime.fromISO(since, { zone: 'utc' })
    : DateTime.fromISO(available[0].before, { zone: 'utc' }).minus({
        years: 1
      });

  while (cursor > startMonth) {
    const before = cursor.toFormat('yyyy-MM');
    // Prefer the page that reaches furthest back while covering the next month.
    const page = available.find(item => item.before >= before);
    const start =
      page &&
      DateTime.fromISO(page.before, { zone: 'utc' }).minus({ years: 1 });

    if (!page?.ratings || !start || start >= cursor) {
      if (since) history.push({ before });

      cursor = cursor.minus({ years: 1 });
      continue;
    }

    const ratings = { ...page.ratings };
    const end = cursor.toSeconds();

    for (const mode of GAME_MODES) {
      ratings[mode] = ratings[mode].filter(point => point.time < end);
    }

    history.push({ before: page.before, ratings });
    cursor = start;
  }

  return history;
}
