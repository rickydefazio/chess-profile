import type {
  ArchivedGame,
  RatingHistory,
  RatingPoint,
  RecentPerformance
} from '@/types/domain';
import { GAME_MODES, createModeMap } from './modes';
import { createStreakCounter } from './streaks';
import { DAY } from './ratings';
import { classifyGame } from './games';

const emptyRecords = () =>
  createModeMap(() => ({ record: { win: 0, loss: 0, draw: 0 } }));

export function createPerformanceSummary(username: string, timestamp: number) {
  const ratings: RatingHistory = createModeMap(() => []);
  const daily = createModeMap(() => new Map<number, RatingPoint>());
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
      if (!match?.outcome) continue;
      const { mode, player, outcome } = match;

      if (
        typeof player.rating === 'number' &&
        Number.isFinite(player.rating) &&
        player.rating > 0
      ) {
        const point = { time: game.endTime, rating: player.rating };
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

      for (const period of ['7', '30', '90', '365'] as const) {
        // Rolling periods use completed games, inclusive of the exact cutoff.
        if (game.endTime >= timestamp - Number(period) * DAY) {
          periods[period][mode].record[outcome]++;
        }
      }
    }
  }

  function finish(): RecentPerformance {
    for (const mode of GAME_MODES) {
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
