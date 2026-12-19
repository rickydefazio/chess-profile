import { ARCHIVE_VERSION } from '@/types';
import type {
  HistoryResponse,
  Profile,
  StatsWithCalculated,
  WinStreaks
} from '@/types';

const headers = { 'x-api-key': process.env.NEXT_PUBLIC_API_KEY || '' };

class ProfileRequestError extends Error {}

export function profileErrorMessage(error: unknown) {
  return error instanceof ProfileRequestError
    ? error.message
    : 'Profile unavailable. Please try again.';
}

export interface ProfileResponse {
  profile: Profile;
  stats: StatsWithCalculated;
  winStreaks: WinStreaks | null;
  timestamp: number;
}

export async function fetchProfile(
  username: string,
  signal?: AbortSignal
): Promise<ProfileResponse> {
  const response = await fetch(
    '/api/profile?' + new URLSearchParams({ username }),
    { headers, signal }
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ProfileRequestError(
      typeof body?.message === 'string' && body.message
        ? body.message
        : 'Profile unavailable. Please try again.'
    );
  }
  return response.json();
}

export function archiveUrl(username: string, month: string) {
  return (
    '/api/history?' +
    new URLSearchParams({ username, month, v: ARCHIVE_VERSION })
  );
}

export async function fetchArchive(
  url: string,
  signal: AbortSignal
): Promise<HistoryResponse> {
  const res = await fetch(url, { headers, signal });
  const data = await res.json();
  if (!res.ok && typeof data?.message === 'string' && data.message)
    return { error: data.message };
  if ('error' in data && typeof data.error === 'string' && data.error)
    return data;
  if (res.ok && 'games' in data && Array.isArray(data.games)) return data;
  throw new Error('Invalid game history response');
}
