import { useEffect, useState } from 'react';
import type { RecentPerformance } from '@/types';

export default function useRecentPerformance(username: string) {
  const [data, setData] = useState<RecentPerformance>();
  const [error, setError] = useState(false);
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    // Prefetch every timeframe after the card mounts, without blocking its render.
    if (data) return;
    const controller = new AbortController();
    setError(false);

    const load = async () => {
      try {
        const response = await fetch(
          `/api/performance?${new URLSearchParams({ username })}`,
          {
            headers: { 'x-api-key': process.env.NEXT_PUBLIC_API_KEY || '' },
            signal: controller.signal
          }
        );
        if (!response.ok) throw new Error('Unable to load recent games');
        const result: RecentPerformance = await response.json();
        if (!controller.signal.aborted) setData(result);
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error(error);
          setError(true);
        }
      }
    };
    void load();
    return () => controller.abort();
  }, [username, data, requestVersion]);

  return {
    data,
    error,
    retry: () => {
      setError(false);
      setRequestVersion((version) => version + 1);
    }
  };
}
