import { buildArchiveUrl, fetchArchive } from '@/lib/api/playerRequests';
import { useState, useEffect } from 'react';
import type { HistoryResult } from '@/types/api';

export default function useGameArchive(username: string, month: string | null) {
  const url = month ? buildArchiveUrl(username, month) : null;
  const [response, setResponse] = useState<{
    url: string;
    data: HistoryResult;
  }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!url) return;

    const archive = url;
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      try {
        const data = await fetchArchive(archive, signal);

        if (!signal.aborted) setResponse({ url: archive, data });
      } catch {
        if (!signal.aborted)
          setResponse({
            url: archive,
            data: { error: 'Game history is unavailable. Please try again.' }
          });
      }
    }

    void load();

    return () => controller.abort();
  }, [url, attempt]);
  const data = url && response?.url === url ? response.data : undefined;

  return {
    games: data && 'games' in data ? data.games : undefined,
    error: data && 'error' in data ? data.error : undefined,
    retry: () => {
      setResponse(undefined);
      setAttempt(n => n + 1);
    }
  };
}
