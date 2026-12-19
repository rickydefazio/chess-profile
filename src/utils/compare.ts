import type { GameType, HistoryGame } from '@/types';
import { DateTime } from 'luxon';
import cleanUsername from './cleanUsername';
import { opponentColor } from './history';
import { GAME_TYPES } from './isGameType';
import { DAY } from './ratingHistory';

export const COMPARE_PERIODS = [
  [30, 'Last 30 Days'],
  [90, 'Last 90 Days'],
  ['6m', 'Last 6 Months'],
  ['1y', 'Last Year']
] as const;
export type Period = (typeof COMPARE_PERIODS)[number][0];
export type Selection = { username: string; opponent: string; mode: GameType };
export const duplicateError = 'Choose two different players.';
export const usernameError =
  'Enter a Chess.com username using letters, numbers, underscores or hyphens.';

const periodKey = 'chess-profile:compare-period';

export function readComparePeriod(): Period {
  try {
    const saved = window.sessionStorage.getItem(periodKey);
    return (
      COMPARE_PERIODS.find(([value]) => String(value) === saved)?.[0] ?? 90
    );
  } catch {
    return 90;
  }
}

export function rememberComparePeriod(period: Period) {
  try {
    window.sessionStorage.setItem(periodKey, String(period));
  } catch {
    // The current comparison still works when storage is blocked.
  }
}

export function handle(value: unknown) {
  if (typeof value !== 'string') return '';
  const input = value.trim().replace(/^@/, '');
  const member = input.match(
    /^(?:https?:\/\/)?(?:www\.)?chess\.com\/(?:member|player)\/([^/?#]+)\/?(?:[?#].*)?$/i
  );
  const name = cleanUsername(member?.[1] ?? input);
  return /^[a-z0-9_-]{1,100}$/.test(name) ? name : '';
}

export function selection(query: Record<string, unknown>) {
  const username = handle(query.username);
  const opponent = handle(query.opponent);
  const mode =
    GAME_TYPES.find(type => type.slice(6) === query.mode) ?? 'chess_rapid';
  const duplicate = !!username && username === opponent;
  const error =
    (query.username != null && !username) ||
    (query.opponent != null && !opponent)
      ? usernameError
      : duplicate
        ? duplicateError
        : '';
  return { username, opponent: duplicate ? '' : opponent, mode, error };
}

export function compareUrl(
  username = '',
  opponent = '',
  mode: GameType = 'chess_rapid'
) {
  const params = new URLSearchParams();
  if (username) params.set('username', handle(username));
  if (opponent) params.set('opponent', handle(opponent));
  if (opponent || mode !== 'chess_rapid') params.set('mode', mode.slice(6));
  return params.size ? '/compare?' + params : '/compare';
}

function windowStart(now: number, period: Period) {
  if (typeof period === 'number') return now - period * DAY;
  // Calendar arithmetic clamps month ends and leap days in UTC.
  return DateTime.fromSeconds(now, { zone: 'utc' })
    .minus({ months: period === '6m' ? 6 : 12 })
    .toSeconds();
}

export function archiveMonths(now: number, period: Period = 90) {
  const cutoff = new Date(windowStart(now, period) * 1000)
    .toISOString()
    .slice(0, 7);
  const cursor = new Date(now * 1000);
  cursor.setUTCDate(1);
  const months = [];
  for (;;) {
    const month = cursor.toISOString().slice(0, 7);
    months.push(month);
    if (month === cutoff) return months;
    cursor.setUTCMonth(cursor.getUTCMonth() - 1);
  }
}

// /api/history already restricts these records to rated, completed standard games.
export function recentGames(games: HistoryGame[], now: number, period: Period) {
  const byId = new Map<string, HistoryGame>();
  const cutoff = windowStart(now, period);
  for (const game of games) {
    if (game.timestamp >= cutoff && game.timestamp <= now)
      byId.set(game.id, game);
  }
  return [...byId.values()].sort((a, b) => b.timestamp - a.timestamp);
}

export function recentOpponents(games: HistoryGame[], exclude = '') {
  const seen = new Set([handle(exclude)]);
  const opponents = [];
  for (const game of games) {
    const name = handle(game[opponentColor(game)].username);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    opponents.push(game);
    if (opponents.length === 4) break;
  }
  return opponents;
}

export function headToHead(
  games: HistoryGame[],
  opponent: string,
  mode: GameType
) {
  const name = handle(opponent);
  const counts = { win: 0, draw: 0, loss: 0 };
  const meetings = games.filter(game => {
    if (
      game.mode !== mode ||
      handle(game[opponentColor(game)].username) !== name
    )
      return false;
    counts[game.outcome]++;
    return true;
  });
  return { meetings, counts };
}

export function validRating(value?: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function forecast(a?: number, b?: number) {
  if (!validRating(a) || !validRating(b)) return null;
  const tenths = Math.round(100 / (1 + 10 ** ((b - a) / 400)));
  return [tenths / 10, (100 - tenths) / 10] as const;
}
