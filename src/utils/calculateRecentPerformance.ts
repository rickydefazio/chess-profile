import type {
  ArchivedGame,
  RatingHistory,
  RatingPoint,
  RecentPerformance,
  RecentPeriod,
  RecordStats
} from '@/types';
import isGameType, { GAME_TYPES } from './isGameType';
import { createStreakCounter } from './getWinStreaks';
import { DAY } from './ratingHistory';

const DRAW_RESULTS = new Set([
  'agreed',
  'repetition',
  'stalemate',
  'insufficient',
  '50move',
  'timevsinsufficient'
]);
const LOSS_RESULTS = new Set([
  'checkmated',
  'timeout',
  'resigned',
  'lose',
  'abandoned'
]);

export function classifyGame(
  game: ArchivedGame,
  normalizedUsername: string,
  timestamp: number
) {
  const mode = `chess_${game.time_class}`;
  if (!isGameType(mode) || game.rules !== 'chess' || !game.rated) return null;
  if (!Number.isFinite(game.end_time) || game.end_time > timestamp) return null;

  const player = [game.white, game.black].find(
    player => player.username.toLowerCase() === normalizedUsername
  );
  if (!player) return null;
  const outcome: 'win' | 'draw' | 'loss' | null =
    player.result === 'win'
      ? 'win'
      : DRAW_RESULTS.has(player.result)
        ? 'draw'
        : LOSS_RESULTS.has(player.result)
          ? 'loss'
          : null;
  return outcome ? { mode, player, outcome } : null;
}

const emptyRecords = (): RecordStats => ({
  chess_rapid: { record: { win: 0, loss: 0, draw: 0 } },
  chess_blitz: { record: { win: 0, loss: 0, draw: 0 } },
  chess_bullet: { record: { win: 0, loss: 0, draw: 0 } }
});

export function createPerformanceSummary(username: string, timestamp: number) {
  const ratings: RatingHistory = {
    chess_rapid: [],
    chess_blitz: [],
    chess_bullet: []
  };
  const daily = {
    chess_rapid: new Map<number, RatingPoint>(),
    chess_blitz: new Map<number, RatingPoint>(),
    chess_bullet: new Map<number, RatingPoint>()
  };
  const cutoff = timestamp - 7 * DAY;
  const periods = {
    '7': emptyRecords(),
    '30': emptyRecords(),
    '90': emptyRecords(),
    '365': emptyRecords()
  };
  const normalizedUsername = username.toLowerCase();

  const counter = createStreakCounter(normalizedUsername, timestamp);

  function add(games: ArchivedGame[]) {
    counter.add(games);
    for (const game of games) {
      const match = classifyGame(game, normalizedUsername, timestamp);
      if (!match) continue;
      const { mode, player, outcome } = match;

      if (
        typeof player.rating === 'number' &&
        Number.isFinite(player.rating) &&
        player.rating > 0
      ) {
        const point = { time: game.end_time, rating: player.rating };
        if (point.time >= cutoff) {
          ratings[mode].push(point);
        } else {
          // Archives can be unsorted. Keep the last rating per UTC day,
          // preferring the later occurrence when timestamps tie.
          const day = Math.floor(point.time / DAY);
          const previous = daily[mode].get(day);
          if (!previous || previous.time <= point.time)
            daily[mode].set(day, point);
        }
      }

      for (const period of ['7', '30', '90', '365'] as RecentPeriod[]) {
        // Rolling periods use completed games, inclusive of the exact cutoff.
        if (game.end_time >= timestamp - Number(period) * DAY) {
          periods[period][mode]!.record[outcome]++;
        }
      }
    }
  }

  function finish(): RecentPerformance {
    for (const mode of GAME_TYPES) {
      ratings[mode] = [...daily[mode].values(), ...ratings[mode]].sort(
        (a, b) => a.time - b.time
      );
    }
    return { timestamp, periods, ratings, winStreaks: counter.streaks };
  }

  return { add, finish };
}

export default function calculateRecentPerformance(
  games: ArchivedGame[],
  username: string,
  timestamp: number
) {
  const summary = createPerformanceSummary(username, timestamp);
  summary.add(games);
  return summary.finish();
}
