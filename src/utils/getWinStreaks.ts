import {
  WIN_STREAK_DAYS,
  type ArchivedGame,
  type GameType,
  type WinStreaks
} from '@/types';
import isGameType, { GAME_TYPES } from './isGameType';
import { DAY } from './ratingHistory';

// The summary receives complete UTC months, newest first. Individual
// archives (including recovered games) may arrive in any order.
export function createStreakCounter(username: string, timestamp: number) {
  const streaks: WinStreaks = {
    chess_rapid: { current: 0, since: null },
    chess_blitz: { current: 0, since: null },
    chess_bullet: { current: 0, since: null }
  };
  const remaining = new Set<GameType>(GAME_TYPES);
  const cutoff = timestamp - WIN_STREAK_DAYS * DAY;

  function add(games: ArchivedGame[]) {
    if (!remaining.size) return;
    const recent = games
      .filter(game => game.end_time >= cutoff && game.end_time <= timestamp)
      .sort((a, b) => b.end_time - a.end_time);
    for (const game of recent) {
      const mode = `chess_${game.time_class}`;
      if (
        !game.rated ||
        game.rules !== 'chess' ||
        !isGameType(mode) ||
        !remaining.has(mode)
      )
        continue;
      const player = [game.white, game.black].find(
        side => side.username.toLowerCase() === username
      );
      if (!player) continue;
      if (player.result === 'win') {
        streaks[mode].current++;
        streaks[mode].since = game.end_time;
      } else {
        remaining.delete(mode);
      }
      if (!remaining.size) break;
    }
  }
  return { add, streaks };
}
