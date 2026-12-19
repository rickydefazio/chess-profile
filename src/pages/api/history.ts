import type { NextApiRequest, NextApiResponse } from 'next';
import {
  ARCHIVE_CACHE_LIMIT,
  type HistoryGame,
  type HistoryResponse
} from '@/types';
import authMiddleware from '@/middlewares/authMiddleware';
import cleanUsername from '@/utils/cleanUsername';
import { ARCHIVE_MONTH } from '@/utils/getRatingPages';
import { getGameArchive } from '@/utils/gameArchive';

type Entry = { games: HistoryGame[]; expires: number };
const cache = new Map<string, Entry>();
const pending = new Map<string, Promise<Entry | null>>();

// Limit distinct archive loads per warm instance, including upstream retries.
const MAX_CONCURRENT_ARCHIVES = 2;
const waiting: Array<() => void> = [];
let active = 0;

async function fetchMonth(username: string, month: string) {
  if (active < MAX_CONCURRENT_ARCHIVES) active++;
  else await new Promise<void>(resolve => waiting.push(resolve));

  try {
    return await getGameArchive(username, month);
  } finally {
    // Pass the slot directly to the oldest waiter, even after a failure.
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}

function archiveEntry(username: string, month: string, current: string) {
  const key = `${username}/${month}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit;

  // Share both queued and active work, independently of the completed cache.
  const existing = pending.get(key);
  if (existing) return existing;

  const request = fetchMonth(username, month)
    .then(games => {
      if (!games) return null;
      const entry = {
        games,
        expires: Date.now() + (month === current ? 300 : 86400) * 1000
      };
      cache.delete(key);
      if (cache.size >= ARCHIVE_CACHE_LIMIT)
        cache.delete(cache.keys().next().value!);
      cache.set(key, entry);
      return entry;
    })
    .finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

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

  try {
    const entry = await archiveEntry(username, month, current);
    if (!entry) return res.status(404).json({ error: 'Player not found' });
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
