import type { ArchivedGame, HistoryGame } from '@/types';
import { classifyGame } from './calculateRecentPerformance';
import { gameDetails } from './gameDetails';
import monthlyArchive from './monthlyArchive';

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
    if (!match) continue;
    const date = new Date(game.end_time * 1000).toISOString();
    if (!date.startsWith(month)) continue;
    const { mode, player, outcome } = match;
    const color = player === game.white ? 'white' : 'black';
    const opponent = color === 'white' ? game.black : game.white;
    const url = /^https:\/\/(www\.)?chess\.com\/game\/live\/\d+$/.test(
      game.url ?? ''
    )
      ? game.url
      : undefined;
    records.push({
      id:
        game.uuid ||
        url ||
        `${game.end_time}-${game.white.username}-${game.black.username}-${mode}`,
      url,
      timestamp: game.end_time,
      day: Number(date.slice(8, 10)),
      mode,
      timeControl: game.time_control,
      color,
      outcome,
      white: { username: game.white.username, rating: game.white.rating },
      black: { username: game.black.username, rating: game.black.rating },
      finish: finishes[player.result] ?? finishes[opponent.result],
      ...gameDetails(game)
    });
  }
  return records.sort((a, b) => b.timestamp - a.timestamp);
}

export async function getGameArchive(username: string, month: string) {
  const entry = await monthlyArchive(username, month);
  return entry && {
    games: archiveGames(entry.games, username, month, Date.now() / 1000),
    expires: entry.expires
  };
}
