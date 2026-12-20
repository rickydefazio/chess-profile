import type { HistoryGame } from '@/types/domain';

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
