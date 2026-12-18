import type { HistoryGame, GameType } from '@/types';
import type { ParsedUrlQuery } from 'node:querystring';
import { ARCHIVE_MONTH } from './getRatingPages';
import { GAME_TYPES } from './isGameType';

export type Filters = {
  mode: GameType | 'all';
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

export function historySelection(query: ParsedUrlQuery, current: string) {
  const { month, mode } = query;
  const slug = typeof mode === 'string' ? mode.toLowerCase() : '';
  return {
    month:
      typeof month === 'string' && ARCHIVE_MONTH.test(month) && month <= current
        ? month
        : current,
    mode: GAME_TYPES.find(type => type.slice(6) === slug) ?? defaults.mode
  };
}

export function historyQuery(
  query: ParsedUrlQuery,
  month: string,
  mode: Filters['mode']
) {
  const next: ParsedUrlQuery = { ...query, month };
  if (mode === 'all') delete next.mode;
  else next.mode = mode.slice(6);
  return next;
}

export function opponentColor(game: HistoryGame) {
  return game.color === 'white' ? 'black' : 'white';
}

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

// Daily groups are newest first, before result filtering and pagination.
export function dailyStreak(games: HistoryGame[]) {
  const outcome = games[0]?.outcome;
  if (!outcome || outcome === 'draw') return null;

  let count = 1;
  while (games[count]?.outcome === outcome) count++;
  return count >= 3 ? { outcome, count } : null;
}

export function gameCount(n: number) {
  return n + (n === 1 ? ' Game' : ' Games');
}

export function moveCount(n: number) {
  return n + (n === 1 ? ' Move' : ' Moves');
}

export const outcomes = ['win', 'draw', 'loss'] as const;
export const labels = { win: 'Wins', draw: 'Draws', loss: 'Losses' };
export function breakdown(games: HistoryGame[]) {
  return outcomes.map(outcome => {
    const count = games.filter(game => game.outcome === outcome).length;
    const rate = games.length
      ? ((100 * count) / games.length).toLocaleString('en-US', {
          maximumFractionDigits: 1
        }) + '%'
      : '—';
    return { outcome, count, rate };
  });
}
