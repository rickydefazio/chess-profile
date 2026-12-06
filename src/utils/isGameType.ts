import type { GameType } from '@/types';

export const GAME_TYPES = ['chess_rapid', 'chess_blitz', 'chess_bullet'] as const;

export default function isGameType(key: string): key is GameType {
  return GAME_TYPES.some(mode => mode === key);
}
