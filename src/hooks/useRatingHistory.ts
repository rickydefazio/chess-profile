import { useEffect, useState } from 'react';
import { DateTime } from 'luxon';
import type {
  GameType,
  Profile,
  RatingHistory,
  RecentPerformance,
  TimePeriod
} from '@/types';
import { ratingTimeline } from '@/utils/ratingHistory';

export default function useRatingHistory(
  profile: Profile,
  recent: RecentPerformance,
  mode: GameType,
  period: TimePeriod,
  currentRating?: number
) {
  // The recent summary includes the full month containing the yearly cutoff.
  const [before, setBefore] = useState(() =>
    DateTime.fromSeconds(recent.timestamp, { zone: 'utc' })
      .minus({ days: 365 })
      .startOf('month')
  );
  const [older, setOlder] = useState<RatingHistory[]>([]);
  const [error, setError] = useState(false);
  const loadOlder =
    period === 'all' && !!profile.joined && profile.joined < before.toSeconds();

  useEffect(() => {
    if (!loadOlder || error) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const query = new URLSearchParams({
          username: profile.username,
          before: before.toFormat('yyyy-MM')
        });
        const response = await fetch(`/api/performance?${query}`, {
          headers: { 'x-api-key': process.env.NEXT_PUBLIC_API_KEY || '' },
          signal: controller.signal
        });
        if (!response.ok) throw new Error('Unable to load rating history');
        const ratings: RatingHistory = await response.json();
        if (controller.signal.aborted) return;
        setOlder(pages => [ratings, ...pages]);
        setBefore(before.minus({ years: 1 }));
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    };
    void load();
    return () => controller.abort();
  }, [before, loadOlder, error, profile.username]);

  const history =
    period === 'all'
      ? [...older.flatMap(page => page[mode]), ...recent.ratings[mode]]
      : recent.ratings[mode];

  return {
    points: ratingTimeline(
      history,
      period,
      Date.now() / 1000,
      currentRating,
      profile.joined
    ),
    loading: loadOlder && !error,
    error: loadOlder && error,
    retry: () => setError(false)
  };
}
