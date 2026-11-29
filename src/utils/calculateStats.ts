import type { BestRating, GameType, Stats, RecordStats } from '@/types';

const GAME_TYPE_KEYS: GameType[] = [
  'chess_rapid',
  'chess_blitz',
  'chess_bullet'
];

export function calculateRecords(stats: RecordStats) {
  let wins = 0;
  let losses = 0;
  let draws = 0;

  for (const key of GAME_TYPE_KEYS) {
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

  for (const type of GAME_TYPE_KEYS) {
    const rating = stats[type]?.last.rating;
    if (rating == null) continue;
    if (bestRating === null || rating > bestRating.rating) {
      bestRating = { type, rating };
    }
  }

  return bestRating;
}

export default function calculateStats(stats: Stats) {
  const records = calculateRecords(stats);
  const bestRating = getBestRating(stats);

  return { records, bestRating };
}
