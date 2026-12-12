import { useState, useEffect } from 'react';
import type { HistoryResponse } from '@/types';

export default function useGameArchive(username: string, month: string) {
  const [response, setResponse] = useState<{
    month: string;
    data: HistoryResponse;
  }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const res = await fetch(
          '/api/history?' + new URLSearchParams({ username, month }),
          {
            signal,
            headers: { 'x-api-key': process.env.NEXT_PUBLIC_API_KEY || '' }
          }
        );
        const data: HistoryResponse = await res.json();
        if (!res.ok && !('error' in data)) throw new Error();
        if (!signal.aborted) setResponse({ month, data });
      } catch {
        if (!signal.aborted)
          setResponse({
            month,
            data: { error: 'Game history is unavailable. Please try again.' }
          });
      }
    }
    void load();
    return () => controller.abort();
  }, [username, month, attempt]);
  const data = response?.month === month ? response.data : undefined;
  return {
    games: data && 'games' in data ? data.games : undefined,
    error: data && 'error' in data ? data.error : undefined,
    retry: () => {
      setResponse(undefined);
      setAttempt(n => n + 1);
    }
  };
}
