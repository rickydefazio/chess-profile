import { useState, useEffect } from 'react';
import type { HistoryResponse } from '@/types';

export default function useGameArchive(username: string, month: string) {
  const url = '/api/history?' + new URLSearchParams({ username, month });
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
        const res = await fetch(url, {
          signal,
          headers: { 'x-api-key': process.env.NEXT_PUBLIC_API_KEY || '' }
        });
        const data: HistoryResponse = await res.json();
        if (signal.aborted) return;
        const valid =
          'error' in data
            ? typeof data.error === 'string' && data.error.length > 0
            : res.ok && Array.isArray(data.games);
        if (!valid) throw new Error('Invalid game history response');
        setResponse({ url, data });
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
