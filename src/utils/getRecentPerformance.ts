import { DateTime } from 'luxon';
import type { ArchivedGame } from '@/types';
import calculateRecentPerformance from './calculateRecentPerformance';
import { UpstreamError } from '@/server/upstream';
import monthlyArchive from './monthlyArchive';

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
    const archive = await monthlyArchive(username, month.toFormat('yyyy-MM'));
    if (!archive)
      throw new UpstreamError('PLAYER_NOT_FOUND', 'Player not found');
    games.push(...archive);
  }

  return calculateRecentPerformance(games, username, now.toSeconds());
}
