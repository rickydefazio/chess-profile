import type { HistoryGame, GameMode } from '@/types/domain';
import type { ParsedUrlQuery } from 'node:querystring';
import { ARCHIVE_MONTH } from './getRatingPages';
import { GAME_MODES, parseGameMode, gameModeSlug } from './gameModes';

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

export function historySelection(query: ParsedUrlQuery, current: string) {
  const { month, mode } = query;
  const slug = typeof mode === 'string' ? mode.toLowerCase() : '';
  return {
    month:
      typeof month === 'string' && ARCHIVE_MONTH.test(month) && month <= current
        ? month
        : current,
    mode: parseGameMode(slug) ?? defaults.mode
  };
}

export function historyQuery(
  query: ParsedUrlQuery,
  month: string,
  mode: Filters['mode']
) {
  const next: ParsedUrlQuery = { ...query, month };
  if (mode === 'all') delete next.mode;
  else next.mode = gameModeSlug(mode);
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
  let wins = 0;
  let longest = 0;
  for (const game of games) {
    wins = game.outcome === 'win' ? wins + 1 : 0;
    longest = Math.max(longest, wins);
  }
  if (longest >= 3) return { outcome: 'win', count: longest } as const;

  // Only show a loss streak if it was active at the end of the day.
  let losses = 0;
  while (games[losses]?.outcome === 'loss') losses++;
  return losses >= 3 ? ({ outcome: 'loss', count: losses } as const) : null;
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

type Frequency = { name: string; count: number };

function mostCommon(names: (string | undefined)[]) {
  const counts = new Map<string, Frequency>();
  for (const value of names) {
    const name = value?.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const entry = counts.get(key);
    if (entry) entry.count++;
    else counts.set(key, { name, count: 1 });
  }
  // Archive order is newest first, so ties favor the most recent game.
  let top: Frequency | undefined;
  for (const entry of counts.values()) {
    if (!top || entry.count > top.count) top = entry;
  }
  return top;
}

function playerRating(game: HistoryGame) {
  const rating = game[game.color].rating;
  return Number.isFinite(rating) ? rating : undefined;
}

// Archives are newest first, so the first finite rating is the latest one.
function latestRating(games: HistoryGame[], mode: GameMode) {
  for (const game of games) {
    if (game.mode !== mode) continue;
    const rating = playerRating(game);
    if (rating !== undefined) return rating;
  }
}

export function needsPriorMonth(games: HistoryGame[], day: number | null) {
  // The full month always needs the previous month when any format has a rating.
  if (day === null) return games.some(game => playerRating(game) !== undefined);
  const modes = new Set<GameMode>();
  for (const game of games) {
    if (game.day === day && playerRating(game) !== undefined) modes.add(game.mode);
  }
  for (const mode of modes) {
    const earlier = games.some(
      game => game.day < day && game.mode === mode && playerRating(game) !== undefined
    );
    if (!earlier) return true;
  }
  return false;
}

export function monthlySummary(
  games: HistoryGame[],
  baseline?: { games: HistoryGame[]; pending: boolean }
) {
  const ratings = GAME_MODES.map(mode => {
    // Archives are newest first, so the first finite rating is the last one
    // held in this period. The change runs from the rating still held at the
    // end of the previous period. For a day, that baseline is earlier games
    // in the month and then the previous month. For the month, it is only
    // the previous month. A format missing from that baseline stays blank.
    const end = latestRating(games, mode);
    if (end === undefined) return { mode, change: null, pending: false };
    const start = baseline ? latestRating(baseline.games, mode) : undefined;
    if (start === undefined)
      return { mode, change: null, pending: baseline?.pending ?? false };
    return { mode, change: end - start, pending: false };
  });
  return {
    ratings,
    opponent: mostCommon(games.map(game => game[opponentColor(game)].username)),
    opening: mostCommon(games.map(game => game.opening))
  };
}
