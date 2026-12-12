import { archiveUrl, fetchArchive } from '@/utils/playerRequests';
import { useState, useEffect } from 'react';
import type { HistoryResponse } from '@/types';

export default function useGameArchive(username: string, month: string) {
  const url = archiveUrl(username, month);
  const [response, setResponse] = useState<{
    url: string;
    data: HistoryResponse;
  }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const data = await fetchArchive(url, signal);
        if (!signal.aborted) setResponse({ url, data });
      } catch {
        if (!signal.aborted)
          setResponse({
            url,
            data: { error: 'Game history is unavailable. Please try again.' }
          });
      }
    }
    void load();
    return () => controller.abort();
  }, [url, attempt]);
  const data = response?.url === url ? response.data : undefined;
  return {
    games: data && 'games' in data ? data.games : undefined,
    error: data && 'error' in data ? data.error : undefined,
    retry: () => {
      setResponse(undefined);
      setAttempt(n => n + 1);
    }
  };
}
