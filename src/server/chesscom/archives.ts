import type { ChessComGame } from '@/types/chessCom';
import { isChessGame } from '@/server/validation';
import { isObject } from '@/domain/validation';
import { monthUrl, playerUrl, requestChess } from '@/server/chesscom/client';
import { cachedMonth } from '@/server/cache/archives';

// Both exports were empty despite an index entry. Keep this out of the
// shared month cache so other callers can still retry the lookup.
export class EmptyListedArchiveError extends Error {}

async function readGames(response: Response): Promise<ChessComGame[]> {
  if (!response.ok)
    throw new Error(`Game archive request failed: ${response.status}`);

  const archive: unknown = await response.json();

  if (
    !isObject(archive) ||
    !Array.isArray(archive.games) ||
    !archive.games.every(isChessGame)
  )
    throw new Error('Invalid game archive response');

  return archive.games;
}

// Chess.com PGNs lack the rated flag. Look up each live game by UUID or
// numeric link in the other player's JSON archive, never by Elo or result.
async function recover(url: string, username: string, month: string) {
  const deadline = AbortSignal.timeout(45_000);
  const pgn = await requestChess(
    url + '/pgn',
    async response => {
      if (!response.ok) throw new Error('Unavailable PGN export');

      const text = await response.text();

      return response.status === 200 && text === '' ? null : text.trim();
    },
    deadline
  );

  if (pgn === null) return null;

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

  const verified: ChessComGame[] = [];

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

// Never treat a malformed index or an upstream outage as an empty year.
export async function archiveIndex(username: string) {
  const base = playerUrl(username);
  const prefix = base + '/games/';
  const months = await requestChess(prefix + 'archives', async response => {
    if (response.status === 404) return null;

    if (!response.ok) throw new Error('Unable to verify archive index');

    const data: unknown = await response.json();

    if (!isObject(data) || !Array.isArray(data.archives))
      throw new Error('Invalid archive index');

    const result = new Set<string>();

    for (const item of data.archives) {
      if (typeof item !== 'string' || !item.toLowerCase().startsWith(prefix))
        throw new Error('Invalid archive index');

      const date = item.slice(prefix.length);

      if (!/^\d{4}\/(0[1-9]|1[0-2])$/.test(date))
        throw new Error('Invalid archive index');

      result.add(date.replace('/', '-'));
    }

    return result;
  });

  if (months) return months;

  const missing = await requestChess(
    base,
    async response => response.status === 404
  );

  if (missing) return null;

  throw new Error('Unable to verify archive index');
}

export default function monthlyArchive(
  username: string,
  month: string,
  {
    index,
    recoverMissing = true
  }: {
    index?: ReadonlySet<string>;
    recoverMissing?: boolean;
  } = {}
) {
  const url = monthUrl(username, month);
  const listed = index?.has(month) ?? false;

  return cachedMonth(
    url,
    month,
    async () => {
      let listedEmpty = false;

      try {
        const result = await requestChess(url, async response => {
          if (response.status !== 404)
            return {
              games: await readGames(response),
              status: response.status
            };

          const failure = await response.json().catch(() => null);

          return { internalError: failure?.code === 0 };
        });

        if (result.games) {
          if (!result.games.length && listed) {
            listedEmpty = result.status === 200;

            throw new Error('Listed archive returned no games');
          }

          return result.games;
        }

        // A 404 can be an internal error even when a month is listed.
        const months = index ?? (await archiveIndex(username));

        if (!months) return null;

        if (result.internalError || months.has(month))
          throw new Error('Monthly archive unavailable');

        return [];
      } catch (error) {
        if (
          !recoverMissing ||
          (error instanceof Error &&
            'code' in error &&
            error.code === 'RATE_LIMITED')
        )
          throw error;

        try {
          const games = await recover(url, username.toLowerCase(), month);

          if (games) return games;

          if (!listedEmpty) throw new Error('Invalid PGN archive');
        } catch (cause) {
          throw new Error(`${error}: PGN recovery failed`, { cause });
        }

        throw new EmptyListedArchiveError(`Empty JSON and PGN for ${month}`);
      }
    },
    listed
  );
}
