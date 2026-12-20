import type { ArchivedGame, GameRecord, HistoryGame } from '@/types/domain';

export function opponentColor(game: HistoryGame) {
  return game.color === 'white' ? 'black' : 'white';
}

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
  const { mode } = game;

  if (!mode || game.rules !== 'chess' || !game.rated) return null;

  if (!Number.isFinite(game.endTime) || game.endTime > timestamp) return null;

  const player = [game.white, game.black].find(
    player => player.username.toLowerCase() === normalizedUsername
  );

  if (!player) return null;

  const outcome: keyof GameRecord | null =
    player.result === 'win'
      ? 'win'
      : DRAW_RESULTS.has(player.result)
        ? 'draw'
        : LOSS_RESULTS.has(player.result)
          ? 'loss'
          : null;

  // An unknown result ends a streak but cannot count toward a record.
  return { mode, player, outcome };
}
