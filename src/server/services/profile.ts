import calculateStats from '@/domain/statistics';
import { playerUrl, requestChess } from '@/server/chesscom/client';
import { getPlayer, cachePlayer } from '@/server/cache/profiles';
import { validProfile, validStats } from '@/lib/api/profileData';
import { isFreshProfile } from '@/server/validation';
import { UpstreamError } from '@/server/upstream';

async function fetchPlayerData(username: string) {
  const base = playerUrl(username);
  const [identity, statistics] = await Promise.allSettled([
    requestChess<unknown>(base, async response => {
      if (response.status === 404)
        throw new UpstreamError('PLAYER_NOT_FOUND', 'Player not found');

      if (!response.ok) throw new Error('Profile request failed');

      return response.json();
    }),
    requestChess<unknown>(base + '/stats', async response => {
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

export async function loadProfile(username: string) {
  const stored = await getPlayer(username).catch(error => {
    console.error('Unable to read profile cache', error);

    return null;
  });

  if (stored && isFreshProfile(stored, username)) {
    const { profile, stats, timestamp } = stored.data;

    return { profile, stats, timestamp };
  }

  const player = await fetchPlayerData(username);
  const timestamp = Date.now() / 1000;
  const playerData = { ...player, timestamp };
  await cachePlayer({ username, data: playerData, timestamp }).catch(error =>
    console.error('Unable to cache profile', error)
  );

  return playerData;
}
