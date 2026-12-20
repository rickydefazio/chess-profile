import { classifyGame } from './games';
import {
  WIN_STREAK_DAYS,
  type ArchivedGame,
  type GameMode,
  type WinStreaks
} from '@/types/domain';
import { GAME_MODES, createModeMap } from './modes';
import { DAY } from './ratings';

// The summary receives complete UTC months, newest first. Individual
// archives (including recovered games) may arrive in any order.
export function createStreakCounter(username: string, timestamp: number) {
  const streaks: WinStreaks = createModeMap(() => ({
    current: 0,
    since: null
  }));
  const remaining = new Set<GameMode>(GAME_MODES);
  const cutoff = timestamp - WIN_STREAK_DAYS * DAY;

  function add(games: ArchivedGame[]) {
    if (!remaining.size) return;

    const recent = games
      .filter(game => game.endTime >= cutoff)
      .sort((a, b) => b.endTime - a.endTime);

    for (const game of recent) {
      const match = classifyGame(game, username, timestamp);

      if (!match || !remaining.has(match.mode)) continue;

      const { mode, outcome } = match;

      if (outcome === 'win') {
        streaks[mode].current++;
        streaks[mode].since = game.endTime;
      } else {
        remaining.delete(mode);
      }

      if (!remaining.size) break;
    }
  }

  return { add, streaks };
}
