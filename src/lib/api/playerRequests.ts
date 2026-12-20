import { ARCHIVE_VERSION } from './archivePolicy';
import type { HistoryResult } from '@/types/api';
import type { HistoryGame, PlayerData } from '@/types/domain';
import { parseProfileResponse } from './profileData';
import { isGameMode } from '@/domain/modes';
import {
  isCount,
  isLiveGameUrl,
  isObject,
  isTimestamp,
  optionalString,
  validPlayer
} from '@/domain/validation';

class ProfileRequestError extends Error {}

export function profileErrorMessage(error: unknown) {
  return error instanceof ProfileRequestError
    ? error.message
    : 'Profile unavailable. Please try again.';
}

export async function fetchProfile(
  username: string,
  signal?: AbortSignal
): Promise<PlayerData> {
  const response = await fetch(
    '/api/profile?' + new URLSearchParams({ username }),
    { signal }
  );

  if (!response.ok) {
    const body = await response.json().catch(() => null);

    throw new ProfileRequestError(
      typeof body?.message === 'string' && body.message
        ? body.message
        : 'Profile unavailable. Please try again.'
    );
  }

  return parseProfileResponse(await response.json());
}

export function buildArchiveUrl(username: string, month: string) {
  return (
    '/api/history?' +
    new URLSearchParams({ username, month, v: ARCHIVE_VERSION })
  );
}

function isHistoryGame(game: unknown): game is HistoryGame {
  return (
    isObject(game) &&
    typeof game.id === 'string' &&
    isTimestamp(game.timestamp) &&
    isCount(game.day) &&
    game.day >= 1 &&
    game.day <= 31 &&
    isGameMode(game.mode) &&
    (game.color === 'white' || game.color === 'black') &&
    (game.outcome === 'win' ||
      game.outcome === 'loss' ||
      game.outcome === 'draw') &&
    validPlayer(game.white) &&
    validPlayer(game.black) &&
    (game.url === undefined || isLiveGameUrl(game.url)) &&
    optionalString(game.timeControl) &&
    optionalString(game.opening) &&
    optionalString(game.finish) &&
    (game.moves === undefined || isCount(game.moves))
  );
}

export async function fetchArchive(
  url: string,
  signal: AbortSignal
): Promise<HistoryResult> {
  const res = await fetch(url, { signal });
  const data: unknown = await res.json();

  if (!isObject(data)) throw new Error('Invalid game history response');

  if (!res.ok && typeof data.message === 'string' && data.message)
    return { error: data.message };

  if ('error' in data && typeof data.error === 'string' && data.error)
    return { error: data.error };

  if (res.ok && Array.isArray(data.games) && data.games.every(isHistoryGame))
    return { games: data.games };

  throw new Error('Invalid game history response');
}
