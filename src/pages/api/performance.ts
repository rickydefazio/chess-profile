import type { NextApiRequest, NextApiResponse } from 'next';
import { DateTime } from 'luxon';
import { withRequestLimits } from '@/server/requestLimits';
import {
  cachePerformance,
  getCachedPerformance,
  getCachedRatingPages
} from '@/firebase-admin';
import {
  isArchiveMonth,
  readUsername,
  sendError,
  sendUpstreamError,
  type ApiError
} from '@/server/api';
import type { PerformanceResponse } from '@/types/api';
import type { RatingPage } from '@/types/domain';
import resolveRatingPages, { archiveRecentYear } from '@/domain/ratingPages';
import {
  validHistoricalPerformance,
  validPerformance
} from '@/utils/performanceData';
import fetchRecentPerformance from '@/utils/fetchRecentPerformance';
import isCacheFresh from '@/utils/isCacheFresh';

export const config = { maxDuration: 60 };

async function loadPerformance(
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
  const performance = await fetchRecentPerformance(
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

async function handler(
  req: NextApiRequest,
  res: NextApiResponse<PerformanceResponse | ApiError>
) {
  const username = readUsername(req, res);
  if (!username) return;

  const { before, since } = req.query;
  const now = DateTime.utc();
  const cutoff = now.minus({ days: 365 }).toFormat('yyyy-MM');
  if (
    (before !== undefined && !isArchiveMonth(before, cutoff)) ||
    (since !== undefined &&
      (before !== undefined || !isArchiveMonth(since, now.toFormat('yyyy-MM'))))
  ) {
    return sendError(res, 'INVALID_MONTH');
  }

  // Overview can request saved pages before the profile supplies a join month.
  const includeSaved = !before && !since && req.query.saved === '1';
  try {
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
    const result = await loadPerformance(
      username,
      before,
      req.query.recover === '1',
      includeSaved ? preloadPages : undefined
    );
    if (result.ratings) {
      res.setHeader(
        'Cache-Control',
        result.provisional ? 'no-store' : 'private, max-age=31536000, immutable'
      );
      return res.status(200).json(result.ratings);
    }
    const performance = result.summary;
    if (since || includeSaved) {
      const pages = await pendingPages;
      const history = resolveRatingPages(performance.timestamp, since, pages ?? []);
      const archive = pages && archiveRecentYear(performance, pages);
      if (archive) {
        await cachePerformance(
          username,
          { ...performance, ratings: archive.ratings },
          archive.before
        ).catch(error =>
          console.error('Unable to save rating history:', error)
        );
      }
      const maxAge = Math.max(
        0,
        Math.floor(performance.timestamp + 3600 - Date.now() / 1000)
      );
      const cacheControl = `private, max-age=${maxAge}`;
      // A skipped read is safe to cache. A failed read returns null.
      const complete = since
        ? history.every(page => page.ratings)
        : pages !== null;
      res.setHeader('Cache-Control', complete ? cacheControl : 'no-store');
      res
        .status(200)
        .json(
          since
            ? { ...performance, history }
            : { ...performance, saved: history }
        );
      return;
    }
    res.status(200).json(performance);
  } catch (error) {
    sendUpstreamError(res, error);
  }
}

export default withRequestLimits('performance', handler);
