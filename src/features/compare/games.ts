import type { GameMode, HistoryGame } from '@/types/domain';
import { DateTime } from 'luxon';
import { parsePlayerInput } from '@/domain/username';
import { opponentColor } from '@/domain/games';
import { DAY } from '@/domain/ratings';
import type { Period } from './periods';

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
