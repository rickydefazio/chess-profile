import { database, waitForCache } from '@/server/firebase';
import type { CachedPlayerProfile } from '@/types/firestore';

export async function cachePlayer(player: CachedPlayerProfile) {
  await waitForCache(
    database()
      .collection('players')
      .doc(player.username)
      .set(player, {
        mergeFields: Object.keys(player)
      })
  );
}

export async function getPlayer(username: string) {
  const snapshot = await waitForCache(
    database().collection('players').doc(username).get()
  );

  return snapshot.data() ?? null;
}
