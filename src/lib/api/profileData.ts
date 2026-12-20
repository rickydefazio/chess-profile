import type { ChessProfile, ChessStats } from '@/types/chessCom';
import type { ProfileResponse } from '@/types/api';
import type { PlayerData } from '@/types/domain';
import { GAME_MODES, isGameMode } from '@/domain/modes';
import {
  isCount,
  isObject,
  isTimestamp,
  optionalString,
  validRecord
} from '@/domain/validation';

export function validProfile(profile: unknown): profile is ChessProfile {
  return (
    isObject(profile) &&
    typeof profile.username === 'string' &&
    !!profile.username.trim() &&
    typeof profile.url === 'string' &&
    /^https:\/\/(?:(?:www|api)\.)?chess\.com\//i.test(profile.url) &&
    optionalString(profile.name) &&
    optionalString(profile.avatar) &&
    optionalString(profile.title) &&
    optionalString(profile.location) &&
    (profile.joined === undefined || isTimestamp(profile.joined)) &&
    (profile.last_online === undefined || isTimestamp(profile.last_online))
  );
}

function validPeak(peak: unknown) {
  return (
    peak === undefined ||
    (isObject(peak) &&
      Number.isFinite(peak.rating) &&
      (peak.date === undefined || isTimestamp(peak.date)) &&
      optionalString(peak.game))
  );
}

export function validStats(stats: unknown): stats is ChessStats {
  if (!isObject(stats)) return false;

  const { tactics, puzzle_rush: rush } = stats;

  if (
    tactics !== undefined &&
    (!isObject(tactics) || !validPeak(tactics.highest))
  )
    return false;

  if (rush !== undefined) {
    if (!isObject(rush)) return false;

    const { best } = rush;

    if (
      best !== undefined &&
      (!isObject(best) ||
        !isCount(best.score) ||
        (best.total_attempts !== undefined && !isCount(best.total_attempts)))
    )
      return false;
  }

  return GAME_MODES.every(mode => {
    const entry = stats[mode];

    return (
      entry === undefined ||
      (isObject(entry) &&
        isObject(entry.last) &&
        Number.isFinite(entry.last.rating) &&
        validPeak(entry.best) &&
        validRecord(entry.record))
    );
  });
}

export function validProfileResponse(data: unknown): data is ProfileResponse {
  if (
    !isObject(data) ||
    !isTimestamp(data.timestamp) ||
    !validProfile(data.profile) ||
    !isObject(data.stats) ||
    !validStats(data.stats)
  )
    return false;

  const calculated = data.stats.calculatedStats;

  if (!isObject(calculated)) return false;

  const { records, bestRating } = calculated;

  return (
    isObject(records) &&
    isCount(records.wins) &&
    isCount(records.losses) &&
    isCount(records.draws) &&
    (bestRating === null ||
      (isObject(bestRating) &&
        isGameMode(bestRating.type) &&
        Number.isFinite(bestRating.rating)))
  );
}

// The public API and existing Firestore data use Chess.com's spelling.
// Only expose supported fields and camelCase names to the UI.
export function parseProfileResponse(data: unknown): PlayerData {
  if (!validProfileResponse(data)) throw new Error('Invalid profile response');

  const { profile, stats, timestamp } = data;
  const { name, username, url, avatar, location, title, joined, last_online } =
    profile;
  const best = stats.puzzle_rush?.best;
  const player: PlayerData = {
    profile: {
      name,
      username,
      url,
      avatar,
      location,
      title,
      joined,
      lastOnline: last_online
    },
    stats: {
      calculatedStats: stats.calculatedStats,
      tactics: stats.tactics,
      puzzleRush: best
        ? { best: { score: best.score, totalAttempts: best.total_attempts } }
        : undefined
    },
    timestamp
  };

  for (const mode of GAME_MODES) {
    const entry = stats[mode];

    if (!entry) continue;

    const { last, best, record } = entry;
    player.stats[mode] = {
      last: { rating: last.rating },
      best: best && { rating: best.rating, date: best.date, game: best.game },
      record: { win: record.win, loss: record.loss, draw: record.draw }
    };
  }

  return player;
}
