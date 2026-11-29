import type { NextApiRequest, NextApiResponse } from 'next';
import authMiddleware from '@/middlewares/authMiddleware';
import { cachePerformance, getCachedPerformance } from '@/firebase-admin';
import cleanUsername from '@/utils/cleanUsername';
import getRecentPerformance from '@/utils/getRecentPerformance';
import withinTimeFrame from '@/utils/withinTimeFrame';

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

  try {
    const cached = await getCachedPerformance(username).catch((error) => {
      console.error('Unable to read performance cache:', error);
      return null;
    });
    if (cached?.periods?.['365'] && withinTimeFrame(cached.timestamp)) {
      res.status(200).json(cached);
      return;
    }
    const performance = await getRecentPerformance(username);
    await cachePerformance(username, performance).catch((error) => {
      console.error('Unable to cache performance:', error);
    });
    res.status(200).json(performance);
  } catch (error) {
    console.error('Unable to fetch recent performance:', error);
    res
      .status(502)
      .json({ error: 'Recent game history is unavailable. Please try again.' });
  }
}

export default authMiddleware(handler);
