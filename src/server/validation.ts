import type { ChessComGame } from '@/types/chessCom';
import type { CachedPlayerProfile } from '@/types/firestore';
import isCacheFresh from '@/server/cache/isCacheFresh';
import { validProfileResponse } from '@/lib/api/profileData';
import {
  isCount,
  isObject,
  isTimestamp,
  optionalString,
  validPlayer
} from '@/domain/validation';

function isGamePlayer(side: unknown) {
  return (
    validPlayer(side) && 'result' in side && typeof side.result === 'string'
  );
}

export function isChessGame(game: unknown): game is ChessComGame {
  return (
    isObject(game) &&
    isGamePlayer(game.white) &&
    isGamePlayer(game.black) &&
    typeof game.rated === 'boolean' &&
    typeof game.rules === 'string' &&
    typeof game.time_class === 'string' &&
    isTimestamp(game.end_time) &&
    optionalString(game.uuid) &&
    optionalString(game.url) &&
    optionalString(game.time_control) &&
    optionalString(game.pgn) &&
    optionalString(game.eco) &&
    optionalString(game.opening) &&
    (game.moves === undefined || isCount(game.moves))
  );
}

export function isFreshProfile(
  stored: unknown,
  username: string
): stored is CachedPlayerProfile {
  return (
    isObject(stored) &&
    stored.username === username &&
    typeof stored.timestamp === 'number' &&
    isCacheFresh(stored.timestamp) &&
    validProfileResponse(stored.data) &&
    stored.data.timestamp === stored.timestamp
  );
}
