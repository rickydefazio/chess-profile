import {
  cachePerformance,
  getCachedPerformance,
  getCachedRatingPages
} from '@/server/cache/performance';
import type { RatingPage } from '@/types/domain';
import resolveRatingPages, { archiveRecentYear } from '@/domain/ratingPages';
import {
  validHistoricalPerformance,
  validPerformance
} from '@/lib/api/performanceData';
import fetchArchivePerformance from '@/server/chesscom/performance';
import isCacheFresh from '@/server/cache/isCacheFresh';

async function loadCachedOrFreshPerformance(
  username: string,
  before: string | undefined,
  recoverMissing: boolean,
  onOlderArchives?: () => void
) {
  const cached = await getCachedPerformance(username, before).catch(error => {
    console.error('Unable to read performance cache:', error);

    return null;
  });

  if (before && validHistoricalPerformance(cached))
    return { ratings: cached.ratings };

  if (!before && validPerformance(cached) && isCacheFresh(cached.timestamp)) {
    if (cached.hasOlderArchives !== false) onOlderArchives?.();

    return { summary: cached };
  }

  const performance = await fetchArchivePerformance(
    username,
    before,
    recoverMissing,
    onOlderArchives
  );

  if (before && 'provisional' in performance)
    return { ratings: performance.ratings, provisional: true };

  await cachePerformance(username, performance, before).catch(error => {
    console.error('Unable to cache performance:', error);
  });

  return before ? { ratings: performance.ratings } : { summary: performance };
}

export async function getPerformance(
  username: string,
  {
    before,
    since,
    cutoff,
    includeSaved,
    recoverMissing
  }: {
    before?: string;
    since?: string;
    cutoff: string;
    includeSaved: boolean;
    recoverMissing: boolean;
  }
) {
  // A known join month lets us start immediately. Otherwise start alongside
  // monthly downloads once the index is available, or use the cached hint.
  let pendingPages: Promise<RatingPage[] | null> | undefined;

  const preloadPages = () => {
    pendingPages = getCachedRatingPages(username).catch(error => {
      console.error('Unable to read rating history:', error);

      return null;
    });
  };

  if (since && since < cutoff) preloadPages();

  const result = await loadCachedOrFreshPerformance(
    username,
    before,
    recoverMissing,
    includeSaved ? preloadPages : undefined
  );

  if (result.ratings)
    return { ratings: result.ratings, provisional: result.provisional };

  const performance = result.summary;

  if (since || includeSaved) {
    const pages = await pendingPages;
    const history = resolveRatingPages(
      performance.timestamp,
      since,
      pages ?? []
    );
    const archive = pages && archiveRecentYear(performance, pages);

    if (archive) {
      await cachePerformance(
        username,
        { ...performance, ratings: archive.ratings },
        archive.before
      ).catch(error => console.error('Unable to save rating history:', error));
    }

    // A skipped read is safe to cache. A failed read returns null.
    const complete = since
      ? history.every(page => page.ratings)
      : pages !== null;

    return {
      summary: since
        ? { ...performance, history }
        : { ...performance, saved: history },
      complete
    };
  }

  return { summary: performance };
}
