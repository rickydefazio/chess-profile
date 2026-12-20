import type { GameMode } from '@/types/domain';
import { gameModeSlug } from '@/domain/modes';
import { parsePlayerInput } from '@/domain/username';

export const DEFAULT_COMPARE_MODE: GameMode = 'chess_rapid';

export function compareUrl(
  username = '',
  opponent = '',
  mode: GameMode = DEFAULT_COMPARE_MODE
) {
  const params = new URLSearchParams();

  if (username) params.set('username', parsePlayerInput(username));

  if (opponent) params.set('opponent', parsePlayerInput(opponent));

  if (opponent || mode !== DEFAULT_COMPARE_MODE)
    params.set('mode', gameModeSlug(mode));

  return params.size ? '/compare?' + params : '/compare';
}
