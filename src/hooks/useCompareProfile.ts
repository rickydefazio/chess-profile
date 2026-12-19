import type { PlayerData } from '@/types/domain';
import { useEffect, useState } from 'react';
import type { GameMode } from '@/types/domain';
import { parsePlayerInput, validRating } from '@/utils/compare';
import { fetchProfile } from '@/utils/playerRequests';

// Share in-flight and resolved requests between the editor and both identities.
// The cache belongs to one Compare page visit.
export function createLookup() {
  const profiles = new Map<string, Promise<PlayerData>>();
  return (username: string) => {
    const existing = profiles.get(username);
    if (existing) return existing;
    const request = fetchProfile(username)
      .then(data => {
        const resolved = parsePlayerInput(data?.profile?.username);
        if (!resolved) throw new Error('Invalid profile');
        if (!profiles.has(resolved)) profiles.set(resolved, request);
        return data;
      })
      .catch(error => {
        profiles.delete(username);
        throw error;
      });
    profiles.set(username, request);
    return request;
  };
}
export type Lookup = ReturnType<typeof createLookup>;

export default function useCompareProfile(
  username: string,
  mode: GameMode,
  lookup: Lookup
) {
  const [result, setResult] = useState<{
    username: string;
    data?: PlayerData;
  }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!username) return;
    let active = true;
    lookup(username).then(
      data => {
        if (active) setResult({ username, data });
      },
      () => {
        if (active) setResult({ username });
      }
    );
    return () => {
      active = false;
    };
  }, [username, lookup, attempt]);

  const current = result?.username === username ? result : undefined;
  const data = current?.data;
  const rating = data?.stats?.[mode]?.last?.rating;
  return {
    name: data?.profile.username ?? username,
    avatar: data?.profile.avatar,
    stats: data?.stats,
    rating: validRating(rating) ? rating : undefined,
    loading: !!username && !current,
    error: !!current && !data,
    retry() {
      setResult(undefined);
      setAttempt(n => n + 1);
    }
  };
}

export type ComparePlayer = ReturnType<typeof useCompareProfile>;
