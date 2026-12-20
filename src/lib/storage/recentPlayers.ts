import normalizeUsername from '@/domain/username';

const key = 'chess-profile:recent-players';
const limit = 5;

export function readRecentPlayers(): string[] {
  try {
    const stored: unknown = JSON.parse(
      window.localStorage.getItem(key) ?? '[]'
    );

    if (!Array.isArray(stored)) return [];

    const players = new Set<string>();

    for (const value of stored) {
      if (typeof value !== 'string') continue;

      const username = normalizeUsername(value);

      if (username) players.add(username);

      if (players.size === limit) break;
    }

    return [...players];
  } catch {
    return [];
  }
}

function saveRecentPlayers(players: string[]) {
  try {
    if (players.length)
      window.localStorage.setItem(key, JSON.stringify(players));
    else window.localStorage.removeItem(key);
  } catch {
    // Search still works when the browser blocks storage or runs out of space.
  }

  return players;
}

export function rememberPlayer(username: string) {
  const players = readRecentPlayers().filter(player => player !== username);
  saveRecentPlayers([username, ...players].slice(0, limit));
}

export function removeRecentPlayer(username: string) {
  return saveRecentPlayers(
    readRecentPlayers().filter(player => player !== username)
  );
}

export function clearRecentPlayers() {
  return saveRecentPlayers([]);
}
