import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { ARCHIVE_VERSION } from './utils/archivePolicy';
import { hasRatings } from './utils/getRatingPages';
import type { PlayerDocument, PerformanceDocument } from './types/firestore';
import type { RecentPerformance } from './types/domain';

// Firestore retries can outlast the API invocation. Bound how long a
// request waits for the optional cache, including writes after a good read.
async function waitForCache<T>(operation: Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('Firestore cache timed out')),
      1500
    );
  });
  try {
    return await Promise.race([operation, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// Initialize inside cache operations so credential errors follow the same
// fallback path as failed reads and writes.
function database() {
  if (getApps().length) return getFirestore();
  const app = initializeApp({
    credential: cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY
    })
  });
  const db = getFirestore(app);
  db.settings({ ignoreUndefinedProperties: true });
  return db;
}

export async function cachePlayer(player: PlayerDocument) {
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

function performanceDocument(username: string, before?: string) {
  const current = database().collection('performance').doc(username);
  return before ? current.collection('history').doc(before) : current;
}

export async function getCachedPerformance(
  username: string,
  before?: string
): Promise<unknown> {
  const snapshot = await waitForCache(
    performanceDocument(username, before).get()
  );
  if (snapshot.get('archiveVersion') !== ARCHIVE_VERSION) return null;
  return snapshot.data();
}

// Read all previously fetched years in one round trip, without their summaries.
export async function getCachedRatingPages(username: string) {
  const snapshot = await waitForCache(
    performanceDocument(username)
      .collection('history')
      .where('archiveVersion', '==', ARCHIVE_VERSION)
      .select('ratings')
      .get()
  );
  return snapshot.docs.flatMap(doc => {
    const ratings: unknown = doc.get('ratings');
    return hasRatings(ratings) ? [{ before: doc.id, ratings }] : [];
  });
}

export async function cachePerformance(
  username: string,
  data: RecentPerformance,
  before?: string
) {
  await waitForCache(
    performanceDocument(username, before).set({
      ...data,
      archiveVersion: ARCHIVE_VERSION
    } satisfies PerformanceDocument)
  );
}
