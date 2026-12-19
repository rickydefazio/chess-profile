import { useEffect, useMemo, useState } from 'react';
import { DateTime } from 'luxon';
import { ARCHIVE_VERSION, PERFORMANCE_VERSION } from '@/utils/archivePolicy';
import { parseOverviewPerformance } from '@/utils/performanceData';
import type { OverviewPerformance } from '@/types/api';
import type { PlayerPerformance, PlayerProfile } from '@/types/domain';
import normalizeUsername from '@/utils/normalizeUsername';
import getRatingPages, { hasRatings } from '@/utils/getRatingPages';

export default function useRecentPerformance(
  profile: Pick<PlayerProfile, 'username' | 'joined'>,
  loadOlder: boolean | ((data: PlayerPerformance) => boolean),
  enabled = true
) {
  const username = normalizeUsername(profile.username);
  const { joined } = profile;
  const [result, setResult] = useState<OverviewPerformance>();
  const [error, setError] = useState(false);
  // Either request can finish first. The join date only determines which
  // saved pages and gaps belong in the all-time chart.
  const data = useMemo(() => {
    if (!result) return;
    const { saved, ...recent } = result;
    const history =
      joined && recent.hasOlderArchives !== false
        ? getRatingPages(
            recent.timestamp,
            DateTime.fromSeconds(joined, { zone: 'utc' }).toFormat('yyyy-MM'),
            saved
          )
        : [];
    return { ...recent, history };
  }, [result, joined]);
  const needsHistory =
    typeof loadOlder === 'function' ? data && loadOlder(data) : loadOlder;
  const before = needsHistory
    ? data?.history.find(page => !page.ratings)?.before
    : undefined;

  useEffect(() => {
    // Warm all game modes together. Only backfill missing years
    // from Chess.com when an all-time chart is actually requested.
    if (!enabled || error || (result && !before)) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const query = new URLSearchParams({ username });
        if (before) query.set('before', before);
        else query.set('saved', '1');
        query.set('v', before ? ARCHIVE_VERSION : PERFORMANCE_VERSION);
        const { signal } = controller;
        let response = await fetch(`/api/performance?${query}`, { signal });
        // Retry transient failures once in a separate invocation. Only this
        // second pass may verify missing games against opponent archives.
        if (!signal.aborted && [502, 503, 504].includes(response.status)) {
          query.set('recover', '1');
          response = await fetch(`/api/performance?${query}`, { signal });
        }
        if (!response.ok) throw new Error('Unable to load game history');
        const body: unknown = await response.json();
        if (controller.signal.aborted) return;

        if (result && before) {
          // An invalid page would leave the same gap and trigger another fetch.
          if (!hasRatings(body)) throw new Error('Invalid rating history');
          setResult({
            ...result,
            saved: [...result.saved, { before, ratings: body }]
          });
        } else {
          setResult(parseOverviewPerformance(body));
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
  }, [username, result, before, error, enabled]);

  return {
    data,
    loadingOlder: !!before,
    error,
    retry: () => setError(false)
  };
}
