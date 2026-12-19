import authMiddleware from '@/middlewares/authMiddleware';
import { ARCHIVE_VERSION, WIN_STREAK_DAYS } from '@/types';
import calculateStats from '@/utils/calculateStats';
import cleanUsername from '@/utils/cleanUsername';
import fetchWithRetry from '@/utils/fetchWithRetry';
import getWinStreaks from '@/utils/getWinStreaks';
import { GAME_TYPES } from '@/utils/isGameType';
import withinTimeFrame from '@/utils/withinTimeFrame';
import { createPlayer, getPlayer, updatePlayer } from '@/firebase-admin';
import { DateTime } from 'luxon';
import type { NextApiRequest, NextApiResponse } from 'next';

async function handler(req: NextApiRequest, res: NextApiResponse) {
  let username = req.query?.username;

  if (!username || username.length === 0 || typeof username !== 'string') {
    res.status(400).json({ error: 'Invalid or missing username parameter.' });
    return;
  }

  const cleanedUsername = cleanUsername(username);

  try {
    const storedPlayer = await getPlayer(cleanedUsername);

    if (
      storedPlayer &&
      storedPlayer.timestamp &&
      withinTimeFrame(storedPlayer.timestamp) &&
      storedPlayer.archiveVersion === ARCHIVE_VERSION &&
      storedPlayer.winStreakDays === WIN_STREAK_DAYS &&
      storedPlayer.winStreakRatedOnly === true &&
      GAME_TYPES.every(mode => storedPlayer.data?.winStreaks?.[mode])
    ) {
      return res.status(200).json(storedPlayer.data);
    }

    const [playerResult, statsResult, winStreaksResult] =
      await Promise.allSettled([
        fetchWithRetry(`https://api.chess.com/pub/player/${cleanedUsername}`),
        fetchWithRetry(
          `https://api.chess.com/pub/player/${cleanedUsername}/stats`
        ),
        getWinStreaks(cleanedUsername)
      ]);

    const playerError =
      playerResult.status === 'rejected' || !playerResult.value.ok;
    const statsError =
      statsResult.status === 'rejected' || !statsResult.value.ok;
    if (playerError || statsError) {
      res.status(400).json({ message: 'Error fetching data from the API' });
      return;
    }

    const profile = await playerResult.value.json();
    const stats = await statsResult.value.json();
    const calculatedStats = calculateStats(stats);

    const winStreaks =
      winStreaksResult.status === 'fulfilled' ? winStreaksResult.value : null;
    if (winStreaksResult.status === 'rejected') {
      console.error(
        `Error fetching win streaks for ${cleanedUsername}:`,
        winStreaksResult.reason
      );
    }

    const timestamp = DateTime.now().toSeconds();
    const playerData = {
      profile,
      stats: { ...stats, calculatedStats },
      timestamp
    };

    if (winStreaks) {
      const data = { ...playerData, winStreaks };
      const cacheEntry = {
        data,
        timestamp,
        archiveVersion: ARCHIVE_VERSION,
        winStreakDays: WIN_STREAK_DAYS,
        winStreakRatedOnly: true
      };
      if (storedPlayer) {
        await updatePlayer(cleanedUsername, cacheEntry);
      } else {
        await createPlayer({ username: cleanedUsername, ...cacheEntry });
      }
    }

    res.status(200).json({ ...playerData, winStreaks });
  } catch (error) {
    console.error('Error in profile API:', error);
    res.status(500).json({ message: 'Internal server error' });
  }
}

export default authMiddleware(handler);
