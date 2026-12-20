import type { GameMode, HistoryGame } from '@/types/domain';

export const baseGame: HistoryGame = {
  id: '1',
  timestamp: Date.UTC(2026, 10, 30, 21, 5) / 1000,
  day: 30,
  mode: 'chess_blitz',
  timeControl: '180+2',
  color: 'black',
  white: { username: 'Opponent', rating: 1520 },
  black: { username: 'Example', rating: 1542 },
  outcome: 'win',
  finish: 'Resignation',
  opening: 'Sicilian Defense',
  moves: 38
};

export function ratedGame(
  day: number,
  rating: number,
  mode: GameMode = 'chess_rapid'
): HistoryGame {
  return {
    ...baseGame,
    id: `${mode}-${day}-${rating}`,
    day,
    mode,
    black: { username: 'Example', rating }
  };
}

export const novemberRatings = [
  ratedGame(14, 1272),
  ratedGame(12, 1280),
  ratedGame(10, 1283),
  ratedGame(8, 1293),
  ratedGame(1, 1284)
];
