import type { NextApiRequest, NextApiResponse } from 'next';
import { DateTime } from 'luxon';
import authMiddleware from '@/middlewares/authMiddleware';
import {
  cachePerformance,
  getCachedPerformance,
  getCachedRatingPages
} from '@/firebase-admin';
import cleanUsername from '@/utils/cleanUsername';
import getRatingPages, {
  ARCHIVE_MONTH,
  archiveRecentYear,
  hasRatings
} from '@/utils/getRatingPages';
import getRecentPerformance from '@/utils/getRecentPerformance';
import withinTimeFrame from '@/utils/withinTimeFrame';

async function loadPerformance(username: string, before?: string) {
  const cached = await getCachedPerformance(username, before).catch(error => {
    console.error('Unable to read performance cache:', error);
    return null;
  });
  if (
    cached?.periods?.['365'] &&
    hasRatings(cached.ratings) &&
    (before || withinTimeFrame(cached.timestamp))
  ) {
    return cached;
  }
  const performance = await getRecentPerformance(username, before);
  await cachePerformance(username, performance, before).catch(error => {
    console.error('Unable to cache performance:', error);
  });
  return performance;
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  if (typeof req.query.username !== 'string') {
    res.status(400).json({ error: 'Invalid username' });
    return;
  }
  const username = cleanUsername(req.query.username);
  if (!/^[a-z0-9_-]{1,100}$/.test(username)) {
    res.status(400).json({ error: 'Invalid username' });
    return;
  }

  const { before, since } = req.query;
  const cutoff = DateTime.utc().minus({ days: 365 }).toFormat('yyyy-MM');
  if (
    (before !== undefined &&
      (typeof before !== 'string' ||
        !ARCHIVE_MONTH.test(before) ||
        before > cutoff)) ||
    (since !== undefined &&
      (typeof since !== 'string' ||
        !ARCHIVE_MONTH.test(since) ||
        before !== undefined))
  ) {
    res.status(400).json({ error: 'Invalid archive month' });
    return;
  }

  try {
    const [performance, pages] = await Promise.all([
      loadPerformance(username, before),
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
    console.error('Unable to fetch recent performance:', error);
    res
      .status(502)
      .json({ error: 'Recent game history is unavailable. Please try again.' });
  }
}

export default authMiddleware(handler);
