import type { ArchivedGame, HistoryGame } from '@/types/domain';
import { classifyGame } from '@/domain/games';
import { isLiveGameUrl } from '@/domain/validation';
import monthlyArchive from '@/server/chesscom/archives';

const finishes: Record<string, string> = {
  agreed: 'Agreement',
  repetition: 'Repetition',
  stalemate: 'Stalemate',
  insufficient: 'Insufficient Material',
  '50move': '50-Move Rule',
  timevsinsufficient: 'Timeout vs. Insufficient Material',
  checkmated: 'Checkmate',
  timeout: 'Timeout',
  resigned: 'Resignation',
  abandoned: 'Abandonment'
};

export function archiveGames(
  games: ArchivedGame[],
  username: string,
  month: string,
  now: number
) {
  const records: HistoryGame[] = [];
  const normalizedUsername = username.toLowerCase();

  for (const game of games) {
    const match = classifyGame(game, normalizedUsername, now);

    if (!match?.outcome) continue;

    const date = new Date(game.endTime * 1000).toISOString();

    if (!date.startsWith(month)) continue;

    const { mode, player, outcome } = match;
    const color = player === game.white ? 'white' : 'black';
    const opponent = color === 'white' ? game.black : game.white;
    const url = isLiveGameUrl(game.url) ? game.url : undefined;
    records.push({
      id:
        game.uuid ||
        url ||
        `${game.endTime}-${game.white.username}-${game.black.username}-${mode}`,
      url,
      timestamp: game.endTime,
      day: Number(date.slice(8, 10)),
      mode,
      timeControl: game.timeControl,
      color,
      outcome,
      white: { username: game.white.username, rating: game.white.rating },
      black: { username: game.black.username, rating: game.black.rating },
      finish: finishes[player.result] ?? finishes[opponent.result],
      opening: game.opening,
      moves: game.moves
    });
  }

  return records.sort((a, b) => b.timestamp - a.timestamp);
}

export async function fetchGameArchive(username: string, month: string) {
  const entry = await monthlyArchive(username, month);

  return (
    entry && {
      games: archiveGames(entry.games, username, month, Date.now() / 1000),
      expires: entry.expires
    }
  );
}
