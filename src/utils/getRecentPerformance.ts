import { DateTime } from 'luxon';
import type { ArchivedGame } from '@/types';
import calculateRecentPerformance from './calculateRecentPerformance';
import fetchWithRetry from './fetchWithRetry';

export default async function getRecentPerformance(
  username: string,
  before?: string
) {
  const now = DateTime.utc();
  const end = before
    ? DateTime.fromISO(before, { zone: 'utc' })
    : now.startOf('month').plus({ months: 1 });
  const firstMonth = before
    ? end.minus({ years: 1 })
    : now.minus({ days: 365 }).startOf('month');
  const games: ArchivedGame[] = [];

  // Serial requests respect Chess.com's rate limits. At most thirteen months are needed.
  for (
    let month = end.minus({ months: 1 });
    month >= firstMonth;
    month = month.minus({ months: 1 })
  ) {
    const response = await fetchWithRetry(
      `https://api.chess.com/pub/player/${encodeURIComponent(username)}/games/${month.toFormat('yyyy/MM')}`,
      2,
      500,
      { signal: AbortSignal.timeout(15000) }
    );
    if (response.status === 404) continue;
    if (!response.ok)
      throw new Error(`Game archive request failed: ${response.status}`);
    const archive = await response.json();
    if (!Array.isArray(archive.games))
      throw new Error('Invalid game archive response');
    games.push(...archive.games);
  }

  return calculateRecentPerformance(games, username, now.toSeconds());
}
