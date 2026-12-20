import { parsePlayerInput } from '@/domain/username';
import type { GameMode, PlayerData } from '@/types/domain';
import usePlayerProfile from '@/hooks/usePlayerProfile';
import { validRating } from '@/domain/ratings';
import { fetchProfile } from '@/lib/api/playerRequests';

// Share in-flight and resolved requests between the editor and both identities.
// The cache belongs to one Compare page visit.
export function createProfileLoader() {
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

export type ProfileLoader = ReturnType<typeof createProfileLoader>;

export default function useCompareProfile(
  username: string,
  mode: GameMode,
  lookup: ProfileLoader
) {
  const profile = usePlayerProfile(username, lookup);
  const data = profile.status === 'success' ? profile.player : undefined;
  const rating = data?.stats?.[mode]?.last?.rating;

  return {
    name: data?.profile.username ?? username,
    avatar: data?.profile.avatar,
    stats: data?.stats,
    rating: validRating(rating) ? rating : undefined,
    loading: profile.status === 'loading',
    error: profile.status === 'error',
    retry: profile.retry
  };
}

export type ComparePlayer = ReturnType<typeof useCompareProfile>;
