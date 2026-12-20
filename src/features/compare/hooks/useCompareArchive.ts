import { useEffect, useState } from 'react';
import { ARCHIVE_CACHE_LIMIT } from '@/lib/api/archivePolicy';
import type { HistoryGame } from '@/types/domain';
import type { HistoryResult } from '@/types/api';
import type { Period } from '../periods';
import { archiveMonths, recentGames } from '@/features/compare/games';
import { buildArchiveUrl, fetchArchive } from '@/lib/api/playerRequests';

// Share successful months across matchups during one visit to Compare.
export function createArchiveLoader() {
  const now = Math.floor(Date.now() / 1000);
  const cache = new Map<string, HistoryGame[]>();

  return async function load(
    username: string,
    period: Period,
    signal: AbortSignal
  ): Promise<HistoryResult | undefined> {
    if (signal.aborted) return;

    const months = archiveMonths(now, period);
    const missing: string[] = [];

    // Promote all hits first. Otherwise a miss can evict the next month
    // we need, causing a cascade of unnecessary requests in a full cache.
    for (const month of months) {
      const url = buildArchiveUrl(username, month);
      const games = cache.get(url);

      if (games) {
        cache.delete(url);
        cache.set(url, games);
      } else {
        missing.push(month);
      }
    }

    // Stop on failure so an exhausted API retry budget doesn't trigger
    // requests for every remaining month.
    for (const month of missing) {
      const url = buildArchiveUrl(username, month);
      const data = await fetchArchive(url, signal).catch(() => undefined);

      if (signal.aborted) return;

      if (!data || 'error' in data)
        return { error: 'Missing game history for ' + month + '.' };

      cache.set(url, data.games);

      if (cache.size > ARCHIVE_CACHE_LIMIT)
        cache.delete(cache.keys().next().value!);
    }

    const games = months.flatMap(month =>
      cache.get(buildArchiveUrl(username, month))!
    );

    return { games: recentGames(games, now, period) };
  };
}

export type ArchiveLoader = ReturnType<typeof createArchiveLoader>;

export default function useCompareArchive(
  username: string,
  period: Period,
  load: ArchiveLoader
) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    username: string;
    period: Period;
    data: HistoryResult;
  }>();

  useEffect(() => {
    if (!username) return;

    const controller = new AbortController();
    const { signal } = controller;
    // Defer the first request past the Strict Mode setup/cleanup cycle.
    void Promise.resolve().then(async () => {
      const data = await load(username, period, signal);

      if (data && !signal.aborted) setResult({ username, period, data });
    });

    return () => controller.abort();
  }, [username, period, load, attempt]);

  const data =
    result?.username === username && result.period === period
      ? result.data
      : undefined;

  return {
    games: data && 'games' in data ? data.games : undefined,
    error: data && 'error' in data ? data.error : undefined,
    retry() {
      setResult(undefined);
      setAttempt(n => n + 1);
    }
  };
}

export type Archive = ReturnType<typeof useCompareArchive>;
