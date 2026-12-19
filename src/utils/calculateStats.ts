import type { ModeRating, StatsByMode, RecordStats } from '@/types/domain';
import { GAME_MODES } from './gameModes';

export function calculateRecords(stats: RecordStats) {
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

export function calculatePerformance(stats: RecordStats) {
  const records = calculateRecords(stats);
  const totalGames = records.wins + records.losses + records.draws;
  const winPercentage = totalGames > 0 ? (records.wins / totalGames) * 100 : null;

  return { ...records, totalGames, winPercentage };
}

export function highestCurrentRating(stats: StatsByMode): ModeRating | null {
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

export function highestPeakRating(stats: StatsByMode) {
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
  const records = calculateRecords(stats);
  const bestRating = highestCurrentRating(stats);

  return { records, bestRating };
}
