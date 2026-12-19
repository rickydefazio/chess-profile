import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { ARCHIVE_VERSION } from './types';
import type { PlayerDocument, RatingHistory, RecentPerformance } from './types';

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
  await database().collection('players').doc(player.username).set(player, {
    mergeFields: Object.keys(player)
  });
}

export async function getPlayer(username: string) {
  const snapshot = await database().collection('players').doc(username).get();
  return snapshot.data() ?? null;
}

function performanceDocument(username: string, before?: string) {
  const current = database().collection('performance').doc(username);
  return before ? current.collection('history').doc(before) : current;
}

export async function getCachedPerformance(
  username: string,
  before?: string
): Promise<RecentPerformance | null> {
  const snapshot = await performanceDocument(username, before).get();
  if (snapshot.get('archiveVersion') !== ARCHIVE_VERSION) return null;
  return snapshot.data() as RecentPerformance;
}

// Read all previously fetched years in one round trip, without their summaries.
export async function getCachedRatingPages(username: string) {
  const snapshot = await performanceDocument(username)
    .collection('history')
    .where('archiveVersion', '==', ARCHIVE_VERSION)
    .select('ratings')
    .get();
  return snapshot.docs.map(doc => ({
    before: doc.id,
    ratings: doc.get('ratings') as RatingHistory | undefined
  }));
}

export async function cachePerformance(
  username: string,
  data: RecentPerformance,
  before?: string
) {
  await performanceDocument(username, before).set({
    ...data,
    archiveVersion: ARCHIVE_VERSION
  });
}
