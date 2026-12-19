import { ARCHIVE_VERSION } from '@/types';
import type {
  HistoryResponse,
  Profile,
  StatsWithCalculated,
  WinStreaks
} from '@/types';

const headers = { 'x-api-key': process.env.NEXT_PUBLIC_API_KEY || '' };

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
  if (!response.ok) throw new Error('Error fetching data from the API');
  return response.json();
}

export function archiveUrl(username: string, month: string) {
  return (
    '/api/history?' + new URLSearchParams({ username, month, v: ARCHIVE_VERSION })
  );
}

export async function fetchArchive(url: string, signal: AbortSignal) {
  const res = await fetch(url, { headers, signal });
  const data: HistoryResponse = await res.json();
  if ('error' in data && typeof data.error === 'string' && data.error)
    return data;
  if (res.ok && 'games' in data && Array.isArray(data.games)) return data;
  throw new Error('Invalid game history response');
}
