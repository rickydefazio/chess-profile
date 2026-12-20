import type { HistoryGame, GameMode } from '@/types/domain';
import { opponentColor } from '@/domain/games';

export type Filters = {
  mode: GameMode | 'all';
  color: HistoryGame['color'] | 'all';
  term: string;
  result: HistoryGame['outcome'] | 'all';
  day: number | null;
};

export const defaults: Filters = {
  mode: 'all',
  color: 'all',
  term: '',
  result: 'all',
  day: null
};

export function selectGames(
  games: HistoryGame[],
  filters: Filters,
  page: number
) {
  const { mode, color, term, day, result } = filters;
  const search = term.trim().toLowerCase();
  const daily = new Map<number, HistoryGame[]>();
  const month = games.filter(game => {
    if (mode !== 'all' && game.mode !== mode) return false;

    if (color !== 'all' && game.color !== color) return false;

    if (!game[opponentColor(game)].username.toLowerCase().includes(search))
      return false;

    if (!daily.has(game.day)) daily.set(game.day, []);

    daily.get(game.day)!.push(game);

    return true;
  });
  const period = day ? (daily.get(day) ?? []) : month;
  const matches = period.filter(
    game => result === 'all' || game.outcome === result
  );
  const size = 6;
  const start = page * size;

  return {
    daily,
    period,
    total: matches.length,
    start,
    rows: matches.slice(start, start + size)
  };
}
