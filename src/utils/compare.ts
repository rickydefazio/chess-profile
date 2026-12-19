import type { GameMode, HistoryGame } from '@/types/domain';
import { DateTime } from 'luxon';
import normalizeUsername from '@/domain/username';
import { opponentColor } from '@/domain/games';
import { parseGameMode, gameModeSlug } from '@/domain/modes';
import { DAY } from '@/domain/ratings';

export const COMPARE_PERIODS = [
  [30, 'Last 30 Days'],
  [90, 'Last 90 Days'],
  ['6m', 'Last 6 Months'],
  ['1y', 'Last Year']
] as const;
export type Period = (typeof COMPARE_PERIODS)[number][0];
export type Selection = { username: string; opponent: string; mode: GameMode };
export const duplicateError = 'Choose two different players.';
export const usernameError =
  'Enter a Chess.com username using letters, numbers, underscores or hyphens.';

const DEFAULT_MODE: GameMode = 'chess_rapid';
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

export function parsePlayerInput(value: unknown) {
  if (typeof value !== 'string') return '';
  const input = value.trim().replace(/^@/, '');
  const member = input.match(
    /^(?:https?:\/\/)?(?:www\.)?chess\.com\/(?:member|player)\/([^/?#]+)\/?(?:[?#].*)?$/i
  );
  const name = normalizeUsername(member?.[1] ?? input);
  return /^[a-z0-9_-]{1,100}$/.test(name) ? name : '';
}

export function parseCompareSelection(query: Record<string, unknown>) {
  const username = parsePlayerInput(query.username);
  const opponent = parsePlayerInput(query.opponent);
  const mode = parseGameMode(query.mode) ?? DEFAULT_MODE;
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
  mode: GameMode = DEFAULT_MODE
) {
  const params = new URLSearchParams();
  if (username) params.set('username', parsePlayerInput(username));
  if (opponent) params.set('opponent', parsePlayerInput(opponent));
  if (opponent || mode !== DEFAULT_MODE) params.set('mode', gameModeSlug(mode));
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
  const seen = new Set([parsePlayerInput(exclude)]);
  const opponents = [];
  for (const game of games) {
    const name = parsePlayerInput(game[opponentColor(game)].username);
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
  mode: GameMode
) {
  const name = parsePlayerInput(opponent);
  const counts = { win: 0, draw: 0, loss: 0 };
  const meetings = games.filter(game => {
    if (
      game.mode !== mode ||
      parsePlayerInput(game[opponentColor(game)].username) !== name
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
