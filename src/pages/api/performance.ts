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
import type {
  OverviewPerformance,
  PlayerPerformance,
  RatingHistory,
  RatingPage,
  RecentPerformance
} from '@/types';
import getRatingPages, { archiveRecentYear } from '@/utils/getRatingPages';
import { validPerformance } from '@/server/validation';
import getRecentPerformance from '@/utils/getRecentPerformance';
import withinTimeFrame from '@/utils/withinTimeFrame';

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
  if (
    cached &&
    validPerformance(cached, !!before) &&
    (before || withinTimeFrame(cached.timestamp))
  ) {
    if (cached.hasOlderArchives !== false) onOlderArchives?.();
    return cached;
  }
  const performance = await getRecentPerformance(
    username,
    before,
    recoverMissing,
    onOlderArchives
  );
  await cachePerformance(username, performance, before).catch(error => {
    console.error('Unable to cache performance:', error);
  });
  return performance;
}

async function handler(
  req: NextApiRequest,
  res: NextApiResponse<
    | RecentPerformance
    | OverviewPerformance
    | PlayerPerformance
    | RatingHistory
    | ApiError
  >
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
    const performance = await loadPerformance(
      username,
      before,
      req.query.recover === '1',
      includeSaved ? preloadPages : undefined
    );
    if (since || includeSaved) {
      const pages = await pendingPages;
      const history = getRatingPages(performance.timestamp, since, pages ?? []);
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
    if (before)
      res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    res.status(200).json(before ? performance.ratings : performance);
  } catch (error) {
    sendUpstreamError(res, error);
  }
}

export default withRequestLimits('performance', handler);
