import { useEffect, useMemo, useState } from 'react';
import type { HistoryGame } from '@/types';
import { archiveMonths, recentGames, type Period } from '@/utils/compare';
import { archiveUrl, fetchArchive } from '@/utils/playerRequests';

export default function useCompareArchive(username: string) {
  const [now] = useState(() => Math.floor(Date.now() / 1000));
  const [cache] = useState(() => new Map<string, HistoryGame[]>());
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    username: string;
    months: Map<string, HistoryGame[]>;
  }>();

  useEffect(() => {
    if (!username) return;
    const controller = new AbortController();
    const { signal } = controller;
    const queue = archiveMonths(now);
    const months = new Map<string, HistoryGame[]>();
    async function worker() {
      while (!signal.aborted && queue.length) {
        const month = queue.shift()!;
        const url = archiveUrl(username, month);
        try {
          let games = cache.get(url);
          if (!games) {
            const data = await fetchArchive(url, signal);
            if (signal.aborted) return;
            if ('error' in data) continue;
            games = data.games;
            cache.set(url, games);
          }
          months.set(month, games);
        } catch {
          // Leave this month missing. Retry only the gaps in the archive.
        }
      }
    }
    // Defer the first requests past the Strict Mode setup/cleanup cycle.
    void Promise.resolve().then(async () => {
      await Promise.all([worker(), worker()]);
      if (!signal.aborted) setResult({ username, months });
    });
    return () => controller.abort();
  }, [username, now, cache, attempt]);

  const archive = useMemo(() => {
    function windowFor(period: Period) {
      if (!username || result?.username !== username) return {};
      const required = archiveMonths(now, period);
      const missing = required.filter(month => !result.months.has(month));
      if (missing.length)
        return {
          error: 'Missing game history for ' + missing.join(', ') + '.'
        };
      const games = required.flatMap(month => result.months.get(month)!);
      return { games: recentGames(games, now, period) };
    }
    return { 30: windowFor(30), 90: windowFor(90) };
  }, [username, result, now]);

  return {
    ...archive,
    retry() {
      setResult(undefined);
      setAttempt(n => n + 1);
    }
  };
}

export type Archive = ReturnType<typeof useCompareArchive>;
