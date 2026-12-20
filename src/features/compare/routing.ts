import { parseGameMode } from '@/domain/modes';
import { parsePlayerInput } from '@/domain/username';
import { DEFAULT_COMPARE_MODE } from '@/lib/compareUrl';
import type { GameMode } from '@/types/domain';

export type Selection = { username: string; opponent: string; mode: GameMode };
export const duplicateError = 'Choose two different players.';
export const usernameError =
  'Enter a Chess.com username using letters, numbers, underscores or hyphens.';

export function parseCompareSelection(query: Record<string, unknown>) {
  const username = parsePlayerInput(query.username);
  const opponent = parsePlayerInput(query.opponent);
  const mode = parseGameMode(query.mode) ?? DEFAULT_COMPARE_MODE;
  const duplicate = !!username && username === opponent;
  const error =
    (query.username != null && !username) ||
    (query.opponent != null && !opponent)
      ? usernameError
      : duplicate
        ? duplicateError
        : '';

  return { username, opponent: duplicate ? '' : opponent, mode, error };
}
