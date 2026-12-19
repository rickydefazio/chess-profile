import type { NextApiRequest, NextApiResponse } from 'next';
import authMiddleware from '@/middlewares/authMiddleware';
import { readUsername, sendUpstreamError, type ApiError } from '@/server/api';
import {
  ARCHIVE_VERSION,
  WIN_STREAK_DAYS,
  type Profile,
  type Stats
} from '@/types';
import type { ProfileResponse } from '@/utils/playerRequests';
import calculateStats from '@/utils/calculateStats';
import fetchWithRetry from '@/utils/fetchWithRetry';
import getWinStreaks from '@/utils/getWinStreaks';
import { getPlayer, cachePlayer } from '@/firebase-admin';
import { isFreshProfile, validProfile, validStats } from '@/server/validation';
import { checkUpstreamStatus, UpstreamError } from '@/server/upstream';

async function loadPlayerData(base: string, signal: AbortSignal) {
  const [player, statistics] = await Promise.all([
    fetchWithRetry(base, 2, 500, { signal }),
    fetchWithRetry(base + '/stats', 2, 500, { signal })
  ]);
  if (player.status === 404)
    throw new UpstreamError('PLAYER_NOT_FOUND', 'Player not found');
  checkUpstreamStatus(player);
  checkUpstreamStatus(statistics);
  if (!player.ok || !statistics.ok) throw new Error('Profile request failed');

  const profile: Profile = await player.json();
  const stats: Stats = await statistics.json();
  if (!validProfile(profile) || !validStats(stats))
    throw new Error('Invalid player data');
  return {
    profile,
    stats: { ...stats, calculatedStats: calculateStats(stats) }
  };
}

async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ProfileResponse | ApiError>
) {
  const username = readUsername(req, res);
  if (!username) return;
  res.setHeader('Cache-Control', 'no-store');

  const stored = await getPlayer(username).catch(error => {
    console.error('Unable to read profile cache', error);
    return null;
  });
  if (stored && isFreshProfile(stored)) {
    return res.status(200).json(stored.data);
  }

  const base =
    'https://api.chess.com/pub/player/' + encodeURIComponent(username);
  const signal = AbortSignal.timeout(15000);
  try {
    const [player, winStreaks] = await Promise.all([
      loadPlayerData(base, signal),
      getWinStreaks(username).catch(error => {
        console.error('Unable to load win streaks', error);
        return null;
      })
    ]);
    const timestamp = Date.now() / 1000;
    const playerData = { ...player, timestamp };

    if (winStreaks) {
      await cachePlayer({
        username,
        data: { ...playerData, winStreaks },
        timestamp,
        archiveVersion: ARCHIVE_VERSION,
        winStreakDays: WIN_STREAK_DAYS,
        winStreakRatedOnly: true
      }).catch(error => console.error('Unable to cache profile', error));
    }

    res.status(200).json({ ...playerData, winStreaks });
  } catch (error) {
    sendUpstreamError(res, error);
  }
}

export default authMiddleware(handler);
