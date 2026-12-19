import type { ArchivedGame } from '@/types';
import { monthUrl, playerUrl, requestChess } from '@/server/chessClient';
import { cachedMonth } from '@/server/archiveCache';

async function readGames(response: Response): Promise<ArchivedGame[]> {
  if (!response.ok)
    throw new Error(`Game archive request failed: ${response.status}`);
  const archive = await response.json();
  if (
    !Array.isArray(archive?.games) ||
    !archive.games.every(
      (game: ArchivedGame) =>
        typeof game?.white?.username === 'string' &&
        typeof game.black?.username === 'string' &&
        typeof game.white.result === 'string' &&
        typeof game.black.result === 'string' &&
        typeof game.rated === 'boolean' &&
        typeof game.time_class === 'string' &&
        typeof game.rules === 'string' &&
        Number.isFinite(game.end_time)
    )
  )
    throw new Error('Invalid game archive response');
  return archive.games;
}

// Chess.com PGNs lack the rated flag. Look up each live game by UUID or
// numeric link in the other player's JSON archive, never by Elo or result.
async function recover(url: string, username: string, month: string) {
  const deadline = AbortSignal.timeout(90000);
  const pgn = await requestChess(
    url + '/pgn',
    async response => {
      if (!response.ok) throw new Error('Unavailable PGN export');
      return (await response.text()).trim();
    },
    deadline
  );
  const opponents = new Map<string, Set<string>>();
  const ids = new Set<string>();
  for (const record of pgn.split(/(?=^\[Event ")/m)) {
    const tags = Object.fromEntries(
      Array.from(record.matchAll(/^\[(\w+) "([^"\r\n]*)"\]\r?$/gm), m => [
        m[1],
        m[2]
      ])
    );
    const white = tags.White?.toLowerCase();
    const black = tags.Black?.toLowerCase();
    const opponent =
      white === username ? black : black === username ? white : null;
    const link = tags.Link?.match(
      /^https:\/\/(?:www\.)?chess\.com\/game\/(live|daily)\/([\da-f-]+)$/i
    );
    if (
      !tags.Event ||
      !opponent ||
      !/^[a-z0-9_-]{1,100}$/.test(opponent) ||
      !link ||
      ids.has(link[2])
    )
      throw new Error('Invalid PGN archive');
    ids.add(link[2]);
    if (link[1] === 'daily') continue;
    if (!opponents.has(opponent)) opponents.set(opponent, new Set());
    opponents.get(opponent)!.add(link[2]);
  }

  // Bound fan-out and keep requests serial. Never publish a partial month.
  if (opponents.size > 50) throw new Error('Too many archives to verify');
  const verified: ArchivedGame[] = [];
  for (const [opponent, pending] of opponents) {
    const games = await requestChess(
      monthUrl(opponent, month),
      readGames,
      deadline
    );
    for (const game of games) {
      const id =
        game.uuid && pending.has(game.uuid)
          ? game.uuid
          : game.url?.split('/').pop();
      if (!id || !pending.has(id)) continue;
      const names = [
        game.white.username.toLowerCase(),
        game.black.username.toLowerCase()
      ];
      if (
        !names.includes(username) ||
        !names.includes(opponent) ||
        typeof game.rated !== 'boolean' ||
        !game.rules ||
        !game.time_class ||
        !game.white.result ||
        !game.black.result ||
        !Number.isFinite(game.end_time) ||
        !new Date(game.end_time * 1000).toISOString().startsWith(month)
      )
        throw new Error('Unverified game metadata');
      verified.push(game);
      pending.delete(id);
    }
    if (pending.size) throw new Error('Incomplete archive recovery');
  }
  return verified;
}

export default function monthlyArchive(username: string, month: string) {
  const url = monthUrl(username, month);
  return cachedMonth(url, month, () =>
    loadMonth(url, username.toLowerCase(), month)
  );
}

async function loadMonth(url: string, username: string, month: string) {
  try {
    const result = await requestChess(url, async response => {
      if (response.status !== 404) return { games: await readGames(response) };
      const failure = await response.json().catch(() => null);
      return { internalError: failure?.code === 0 };
    });
    if (result.games) return result.games;

    // A 404 can be an internal error, even when the month is listed.
    const base = playerUrl(username);
    const prefix = base + '/games/';
    const archives = await requestChess(prefix + 'archives', async index => {
      if (index.status === 404) return null;
      if (!index.ok) throw new Error('Unable to verify archive index');
      const data = await index.json();
      if (!Array.isArray(data?.archives))
        throw new Error('Invalid archive index');
      return data.archives as unknown[];
    });
    if (archives === null) {
      const missing = await requestChess(
        base,
        async profile => profile.status === 404
      );
      if (missing) return null;
      throw new Error('Unable to verify archive index');
    }
    if (
      !archives.every(
        item =>
          typeof item === 'string' &&
          item.toLowerCase().startsWith(prefix) &&
          /^\d{4}\/(0[1-9]|1[0-2])$/.test(item.slice(prefix.length))
      )
    )
      throw new Error('Invalid archive index');
    if (
      result.internalError ||
      archives.some(
        item => typeof item === 'string' && item.toLowerCase() === url
      )
    )
      throw new Error('Monthly archive unavailable');
    return [];
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      error.code === 'RATE_LIMITED'
    )
      throw error;
    try {
      return await recover(url, username, month);
    } catch (cause) {
      throw new Error(`${error}: PGN recovery failed`, { cause });
    }
  }
}
