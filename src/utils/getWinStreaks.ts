import { DateTime } from 'luxon';
import { WIN_STREAK_DAYS } from '@/types';
import type { ArchivedGame, GameType, WinStreaks } from '@/types';
import fetchWithRetry from './fetchWithRetry';
import isGameType, { GAME_TYPES } from './isGameType';

export default async function getWinStreaks(
  username: string
): Promise<WinStreaks> {
  const streaks: WinStreaks = {
    chess_rapid: { current: 0, since: null },
    chess_blitz: { current: 0, since: null },
    chess_bullet: { current: 0, since: null }
  };
  const remainingModes = new Set<GameType>(GAME_TYPES);
  const now = DateTime.utc();
  const cutoff = now.minus({ days: WIN_STREAK_DAYS });
  const firstMonth = cutoff.startOf('month');
  const cutoffSeconds = cutoff.toSeconds();
  const nowSeconds = now.toSeconds();
  const normalizedUsername = username.toLowerCase();

  for (
    let month = now.startOf('month');
    month >= firstMonth && remainingModes.size > 0;
    month = month.minus({ months: 1 })
  ) {
    const url = `https://api.chess.com/pub/player/${encodeURIComponent(normalizedUsername)}/games/${month.toFormat('yyyy/MM')}`;
    const response = await fetchWithRetry(url);
    if (response.status === 404) continue;
    if (!response.ok) {
      throw new Error(`Game archive request failed: ${response.status}`);
    }

    const archive = await response.json();
    if (!Array.isArray(archive.games)) {
      throw new Error('Invalid game archive response');
    }

    const games: ArchivedGame[] = archive.games;
    const recentGames = games
      .filter(game => game.end_time >= cutoffSeconds && game.end_time <= nowSeconds)
      .sort((first, second) => second.end_time - first.end_time);
    for (const game of recentGames) {
      const mode = `chess_${game.time_class}`;
      if (
        !game.rated ||
        game.rules !== 'chess' ||
        !isGameType(mode) ||
        !remainingModes.has(mode)
      ) {
        continue;
      }

      const player = [game.white, game.black].find(
        side => side.username.toLowerCase() === normalizedUsername
      );
      if (!player) continue;
      if (player.result === 'win') {
        streaks[mode].current++;
        streaks[mode].since = game.end_time;
      } else {
        remainingModes.delete(mode);
      }

      if (remainingModes.size === 0) break;
    }
  }

  return streaks;
}
