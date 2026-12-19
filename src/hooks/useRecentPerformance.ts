import { useEffect, useState } from 'react';
import { DateTime } from 'luxon';
import { ARCHIVE_VERSION } from '@/types';
import type { PlayerPerformance, Profile, RatingHistory } from '@/types';
import cleanUsername from '@/utils/cleanUsername';

export default function useRecentPerformance(
  profile: Profile,
  loadOlder: boolean | ((data: PlayerPerformance) => boolean)
) {
  const username = cleanUsername(profile.username);
  const { joined } = profile;
  const [data, setData] = useState<PlayerPerformance>();
  const [error, setError] = useState(false);
  const needsHistory =
    typeof loadOlder === 'function' ? data && loadOlder(data) : loadOlder;
  const before = needsHistory
    ? data?.history.find(page => !page.ratings)?.before
    : undefined;

  useEffect(() => {
    // Warm all modes when the profile opens. Only backfill missing years
    // from Chess.com when an all-time chart is actually requested.
    if (error || (data && !before)) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const query = new URLSearchParams({ username });
        if (before) {
          query.set('before', before);
        } else if (joined) {
          query.set(
            'since',
            DateTime.fromSeconds(joined, { zone: 'utc' }).toFormat('yyyy-MM')
          );
        }
        query.set('v', ARCHIVE_VERSION);
        const response = await fetch(`/api/performance?${query}`, {
          headers: { 'x-api-key': process.env.NEXT_PUBLIC_API_KEY || '' },
          signal: controller.signal
        });
        if (!response.ok) throw new Error('Unable to load game history');
        const result = await response.json();
        if (controller.signal.aborted) return;

        if (data && before) {
          const ratings: RatingHistory = result;
          setData({
            ...data,
            history: data.history.map(page =>
              page.before === before ? { before, ratings } : page
            )
          });
        } else {
          setData({ history: [], ...result });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error(error);
          setError(true);
        }
      }
    };
    void load();
    return () => controller.abort();
  }, [username, joined, data, before, error]);

  return {
    data,
    loadingOlder: !!before,
    error,
    retry: () => setError(false)
  };
}
