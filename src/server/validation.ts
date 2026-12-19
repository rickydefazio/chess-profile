import {
  ARCHIVE_VERSION,
  WIN_STREAK_DAYS,
  type PlayerDocument,
  type GameMode,
  type Profile,
  type Stats,
  type RecentPerformance
} from '@/types';
import withinTimeFrame from '@/utils/withinTimeFrame';
import isGameType, { GAME_TYPES } from '@/utils/isGameType';
import { hasRatings } from '@/utils/getRatingPages';

export function validProfile(profile: Profile) {
  return (
    typeof profile?.username === 'string' &&
    !!profile.username.trim() &&
    typeof profile.url === 'string' &&
    !!profile.url
  );
}

function validRecord(record?: GameMode['record']) {
  return [record?.win, record?.loss, record?.draw].every(
    count => typeof count === 'number' && Number.isInteger(count) && count >= 0
  );
}

export function validStats(stats: Stats) {
  return (
    !!stats &&
    typeof stats === 'object' &&
    !Array.isArray(stats) &&
    GAME_TYPES.every(mode => {
      const entry = stats[mode];
      return (
        entry === undefined ||
        (Number.isFinite(entry?.last?.rating) && validRecord(entry?.record))
      );
    })
  );
}

export function validPerformance(data: RecentPerformance) {
  return (
    Number.isFinite(data.timestamp) &&
    hasRatings(data.ratings) &&
    (['7', '30', '90', '365'] as const).every(period =>
      GAME_TYPES.every(mode =>
        validRecord(data.periods?.[period]?.[mode]?.record)
      )
    )
  );
}

export function isFreshProfile(
  stored: Partial<PlayerDocument>
): stored is PlayerDocument {
  const { timestamp, data } = stored;
  if (
    timestamp === undefined ||
    !withinTimeFrame(timestamp) ||
    stored.archiveVersion !== ARCHIVE_VERSION ||
    stored.winStreakDays !== WIN_STREAK_DAYS ||
    stored.winStreakRatedOnly !== true ||
    !data ||
    data.timestamp !== timestamp ||
    !validProfile(data.profile) ||
    !validStats(data.stats)
  )
    return false;

  const best = data.stats.calculatedStats?.bestRating;
  if (
    best !== null &&
    (!best || !isGameType(best.type) || !Number.isFinite(best.rating))
  )
    return false;

  return GAME_TYPES.every(mode => {
    const streak = data.winStreaks?.[mode];
    if (!Number.isInteger(streak?.current) || streak.current < 0) return false;
    return streak.current === 0
      ? streak.since === null
      : Number.isFinite(streak.since);
  });
}
