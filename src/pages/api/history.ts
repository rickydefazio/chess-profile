import type { NextApiRequest, NextApiResponse } from 'next';
import type { HistoryGame, HistoryResponse } from '@/types';
import authMiddleware from '@/middlewares/authMiddleware';
import cleanUsername from '@/utils/cleanUsername';
import { ARCHIVE_MONTH } from '@/utils/getRatingPages';
import { getGameArchive } from '@/utils/gameArchive';

const cache = new Map<string, { games: HistoryGame[]; expires: number }>();

async function handler(
  req: NextApiRequest,
  res: NextApiResponse<HistoryResponse>
) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const username =
    typeof req.query.username === 'string'
      ? cleanUsername(req.query.username)
      : '';
  if (!/^[a-z0-9_-]{1,100}$/.test(username))
    return res.status(400).json({ error: 'Invalid username' });
  const { month } = req.query;
  const current = new Date().toISOString().slice(0, 7);
  if (
    typeof month !== 'string' ||
    !ARCHIVE_MONTH.test(month) ||
    month > current
  )
    return res.status(400).json({ error: 'Invalid archive month' });

  const key = `${username}/${month}`;
  try {
    let entry = cache.get(key);
    if (!entry || entry.expires <= Date.now()) {
      const games = await getGameArchive(username, month);
      if (!games) return res.status(404).json({ error: 'Player not found' });
      entry = {
        games,
        expires: Date.now() + (month === current ? 300 : 86400) * 1000
      };
      // Bound memory on warm server instances. No changes to the ratings cache.
      cache.delete(key);
      if (cache.size >= 32) cache.delete(cache.keys().next().value!);
      cache.set(key, entry);
    }
    const ttl = Math.floor((entry.expires - Date.now()) / 1000);
    res.setHeader('Cache-Control', `private, max-age=${ttl}`);
    res.status(200).json({ games: entry.games });
  } catch (error) {
    console.error('Unable to fetch game history:', error);
    res
      .status(502)
      .json({ error: 'Game history is unavailable. Please try again.' });
  }
}
export default authMiddleware(handler);
