import type {
  ArchivedGame,
  RecentPerformance,
  RecentPeriod,
  RecordStats
} from '@/types';
import isGameType from './isGameType';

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

const emptyRecords = (): RecordStats => ({
  chess_rapid: { record: { win: 0, loss: 0, draw: 0 } },
  chess_blitz: { record: { win: 0, loss: 0, draw: 0 } },
  chess_bullet: { record: { win: 0, loss: 0, draw: 0 } }
});

export default function calculateRecentPerformance(
  games: ArchivedGame[],
  username: string,
  timestamp: number
): RecentPerformance {
  const periods = {
    '7': emptyRecords(),
    '30': emptyRecords(),
    '90': emptyRecords(),
    '365': emptyRecords()
  };
  const normalizedUsername = username.toLowerCase();

  for (const game of games) {
    const mode = `chess_${game.time_class}`;
    if (!isGameType(mode) || game.rules !== 'chess' || !game.rated) continue;
    if (!Number.isFinite(game.end_time) || game.end_time > timestamp) continue;

    const player = [game.white, game.black].find(
      (player) => player.username.toLowerCase() === normalizedUsername
    );
    if (!player) continue;
    const outcome =
      player.result === 'win'
        ? 'win'
        : DRAW_RESULTS.has(player.result)
          ? 'draw'
          : LOSS_RESULTS.has(player.result)
            ? 'loss'
            : null;
    if (!outcome) continue;

    for (const period of ['7', '30', '90', '365'] as RecentPeriod[]) {
      // Rolling periods use completed games, inclusive of the exact cutoff.
      if (game.end_time >= timestamp - Number(period) * 86400) {
        periods[period][mode]!.record[outcome]++;
      }
    }
  }

  return { timestamp, periods };
}
