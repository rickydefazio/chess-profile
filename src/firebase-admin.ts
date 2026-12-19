import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { ARCHIVE_VERSION } from './types';
import type { PlayerDocument, RatingHistory, RecentPerformance } from './types';

if (!getApps().length) {
  const app = initializeApp({
    credential: cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY
    })
  });
  getFirestore(app).settings({ ignoreUndefinedProperties: true });
}

const db = getFirestore();

export async function createPlayer(player: PlayerDocument): Promise<void> {
  await db.collection('players').doc(player.username).set(player);
}

export async function updatePlayer(
  username: string,
  updateData: Partial<PlayerDocument>
) {
  await db.collection('players').doc(username).update(updateData);
}

export async function getPlayer(username: string) {
  const snapshot = await db.collection('players').doc(username).get();

  if (!snapshot.exists) {
    console.warn('No such player exists in the database.');
    return null;
  }

  const data = snapshot.data();

  if (!data) {
    console.warn('No data found for player:', username);
    return null;
  }

  return data;
}

function performanceDocument(username: string, before?: string) {
  const current = db.collection('performance').doc(username);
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
