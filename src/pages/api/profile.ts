import type { NextApiRequest, NextApiResponse } from 'next';
import { withRequestLimits } from '@/server/requestLimits';
import { readUsername, sendUpstreamError, type ApiError } from '@/server/api';
import {
  ARCHIVE_VERSION,
  WIN_STREAK_DAYS,
  type Profile,
  type Stats
} from '@/types';
import type { ProfileResponse } from '@/utils/playerRequests';
import calculateStats from '@/utils/calculateStats';
import { playerUrl, requestChess } from '@/server/chessClient';
import getWinStreaks from '@/utils/getWinStreaks';
import { getPlayer, cachePlayer } from '@/firebase-admin';
import { isFreshProfile, validProfile, validStats } from '@/server/validation';
import { UpstreamError } from '@/server/upstream';

async function loadPlayerData(username: string) {
  const base = playerUrl(username);
  const [identity, statistics] = await Promise.allSettled([
    requestChess<Profile>(base, async response => {
      if (response.status === 404)
        throw new UpstreamError('PLAYER_NOT_FOUND', 'Player not found');
      if (!response.ok) throw new Error('Profile request failed');
      return response.json();
    }),
    requestChess<Stats>(base + '/stats', async response => {
      if (!response.ok) throw new Error('Stats request failed');
      return response.json();
    })
  ]);
  // Missing players often return two 404s. Prefer the identity result
  // regardless of which request finishes first.
  if (identity.status === 'rejected') throw identity.reason;
  if (statistics.status === 'rejected') throw statistics.reason;
  const profile = identity.value;
  const stats = statistics.value;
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

  try {
    const player = await loadPlayerData(username);
    const winStreaks = await getWinStreaks(username).catch(error => {
      console.error('Unable to load win streaks', error);
      return null;
    });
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

export default withRequestLimits('profile', handler);
