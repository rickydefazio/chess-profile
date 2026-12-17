import type { BestRating, Stats, RecordStats } from '@/types';
import { GAME_TYPES } from './isGameType';

export function calculateRecords(stats: RecordStats) {
  let wins = 0;
  let losses = 0;
  let draws = 0;

  for (const key of GAME_TYPES) {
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

export function getBestRating(stats: Stats): BestRating | null {
  let bestRating: BestRating | null = null;

  for (const type of GAME_TYPES) {
    const rating = stats[type]?.last.rating;
    if (rating == null) continue;
    if (bestRating === null || rating > bestRating.rating) {
      bestRating = { type, rating };
    }
  }

  return bestRating;
}

export function getPeakRating(stats: Stats) {
  let peak: (BestRating & { date?: number }) | null = null;
  for (const type of GAME_TYPES) {
    const best = stats[type]?.best;
    if (best?.rating == null || !Number.isFinite(best.rating)) continue;
    if (!peak || best.rating > peak.rating) {
      peak = { type, rating: best.rating, date: best.date };
    }
  }
  return peak;
}

export default function calculateStats(stats: Stats) {
  const records = calculateRecords(stats);
  const bestRating = getBestRating(stats);

  return { records, bestRating };
}
