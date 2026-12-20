import type { ModeRating, StatsByMode, RecordsByMode } from '@/types/domain';
import { GAME_MODES } from './modes';

export function aggregateRecords(stats: RecordsByMode) {
  let wins = 0;
  let losses = 0;
  let draws = 0;

  for (const key of GAME_MODES) {
    wins += stats[key]?.record.win ?? 0;
    losses += stats[key]?.record.loss ?? 0;
    draws += stats[key]?.record.draw ?? 0;
  }

  return { wins, losses, draws };
}

export function calculatePerformance(stats: RecordsByMode) {
  const records = aggregateRecords(stats);
  const totalGames = records.wins + records.losses + records.draws;
  const winPercentage =
    totalGames > 0 ? (records.wins / totalGames) * 100 : null;

  return { ...records, totalGames, winPercentage };
}

export function getHighestCurrentRating(stats: StatsByMode): ModeRating | null {
  let bestRating: ModeRating | null = null;

  for (const type of GAME_MODES) {
    const rating = stats[type]?.last.rating;

    if (rating == null) continue;

    if (bestRating === null || rating > bestRating.rating) {
      bestRating = { type, rating };
    }
  }

  return bestRating;
}

export function getHighestPeakRating(stats: StatsByMode) {
  let peak: (ModeRating & { date?: number }) | null = null;

  for (const type of GAME_MODES) {
    const best = stats[type]?.best;

    if (best?.rating == null || !Number.isFinite(best.rating)) continue;

    if (!peak || best.rating > peak.rating) {
      peak = { type, rating: best.rating, date: best.date };
    }
  }

  return peak;
}

export default function calculateStats(stats: StatsByMode) {
  const records = aggregateRecords(stats);
  const bestRating = getHighestCurrentRating(stats);

  return { records, bestRating };
}
