import { database, waitForCache } from '@/server/firebase';
import { ARCHIVE_VERSION } from '@/lib/api/archivePolicy';
import { hasRatings } from '@/domain/ratingPages';
import type { PerformanceDocument } from '@/types/firestore';
import type { RecentPerformance } from '@/types/domain';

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
