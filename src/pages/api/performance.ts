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
  PlayerPerformance,
  RatingHistory,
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
  recoverMissing: boolean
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
    return cached;
  }
  const performance = await getRecentPerformance(
    username,
    before,
    recoverMissing
  );
  await cachePerformance(username, performance, before).catch(error => {
    console.error('Unable to cache performance:', error);
  });
  return performance;
}

async function handler(
  req: NextApiRequest,
  res: NextApiResponse<
    RecentPerformance | PlayerPerformance | RatingHistory | ApiError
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

  try {
    const [performance, pages] = await Promise.all([
      loadPerformance(username, before, req.query.recover === '1'),
      since && since < cutoff
        ? getCachedRatingPages(username).catch(error => {
            console.error('Unable to read rating history:', error);
            return null;
          })
        : null
    ]);
    if (since) {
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
      // A partial response would hide newly saved years on the next visit.
      const maxAge = Math.max(
        0,
        Math.floor(performance.timestamp + 3600 - Date.now() / 1000)
      );
      res.setHeader(
        'Cache-Control',
        history.every(page => page.ratings)
          ? `private, max-age=${maxAge}`
          : 'no-store'
      );
      res.status(200).json({ ...performance, history });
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
