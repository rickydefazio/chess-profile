import { DateTime } from 'luxon';
import { createPerformanceSummary } from './calculateRecentPerformance';
import { UpstreamError } from '@/server/upstream';
import monthlyArchive, {
  archiveIndex,
  EmptyListedArchiveError
} from './monthlyArchive';

export default async function fetchRecentPerformance(
  username: string,
  before?: string,
  recoverMissing = false,
  onOlderArchives?: () => void
) {
  const now = DateTime.utc();
  const end = before
    ? DateTime.fromISO(before, { zone: 'utc' })
    : now.startOf('month').plus({ months: 1 });
  const firstMonth = before
    ? end.minus({ years: 1 })
    : now.minus({ days: 365 }).startOf('month');
  const summary = createPerformanceSummary(username, now.toSeconds());

  const index = await archiveIndex(username).catch(error => {
    if (
      error instanceof Error &&
      'code' in error &&
      error.code === 'RATE_LIMITED'
    )
      throw error;
    // The index is an optimization. If it fails, check every month directly.
    return undefined;
  });
  if (index === null)
    throw new UpstreamError('PLAYER_NOT_FOUND', 'Player not found');

  // The same index used to skip empty months can rule out older years.
  const cutoff = firstMonth.toFormat('yyyy-MM');
  const hasOlderArchives =
    !before && index ? [...index].some(month => month < cutoff) : undefined;
  if (hasOlderArchives !== false) onOlderArchives?.();

  // The index can lag the first game of the current UTC month.
  const current = now.toFormat('yyyy-MM');
  let provisional = false;
  for (
    let month = end.minus({ months: 1 });
    month >= firstMonth;
    month = month.minus({ months: 1 })
  ) {
    const key = month.toFormat('yyyy-MM');
    if (index && key !== current && !index.has(key)) continue;
    let archive;
    try {
      archive = await monthlyArchive(username, key, { index, recoverMissing });
    } catch (error) {
      // Only a historical chart can use the remaining months. Rolling
      // records and win streaks still require the full archive.
      if (
        !before ||
        !recoverMissing ||
        !(error instanceof EmptyListedArchiveError)
      )
        throw error;
      provisional = true;
      continue;
    }
    if (!archive)
      throw new UpstreamError('PLAYER_NOT_FOUND', 'Player not found');
    summary.add(archive.games);
  }

  const result = summary.finish();
  if (provisional) return { ...result, provisional: true };
  return hasOlderArchives === undefined
    ? result
    : { ...result, hasOlderArchives };
}
