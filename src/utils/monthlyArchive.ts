import type { ArchivedGame } from '@/types';
import { checkUpstreamStatus, UpstreamError } from '@/server/upstream';
import fetchWithRetry from './fetchWithRetry';

const playerUrl = (name: string) =>
  'https://api.chess.com/pub/player/' + encodeURIComponent(name.toLowerCase());

async function request(url: string, deadline?: AbortSignal) {
  const timeout = AbortSignal.timeout(15000);
  const response = await fetchWithRetry(url, 2, 500, {
    signal: deadline ? AbortSignal.any([deadline, timeout]) : timeout
  });
  checkUpstreamStatus(response);
  return response;
}

async function readGames(response: Response): Promise<ArchivedGame[]> {
  if (!response.ok)
    throw new Error(`Game archive request failed: ${response.status}`);
  const archive = await response.json();
  if (!Array.isArray(archive?.games))
    throw new Error('Invalid game archive response');
  return archive.games;
}

// Chess.com PGNs lack the rated flag. Look up each live game by UUID or
// numeric link in the other player's JSON archive, never by Elo or result.
async function recover(url: string, username: string, month: string) {
  const deadline = AbortSignal.timeout(90000);
  const response = await request(url + '/pgn', deadline);
  if (!response.ok) throw new Error('Unavailable PGN export');
  const pgn = (await response.text()).trim();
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
    const other = playerUrl(opponent) + '/games/' + month.replace('-', '/');
    const games = await readGames(await request(other, deadline));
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

// Share expensive recovery across simultaneous history, performance and
// streak requests. Keep only complete, closed months on warm instances.
const pending = new Map<string, Promise<ArchivedGame[] | null>>();
const recovered = new Map<string, { games: ArchivedGame[]; expires: number }>();

export default async function monthlyArchive(username: string, month: string) {
  const base = playerUrl(username);
  const url = base + '/games/' + month.replace('-', '/');
  const cached = recovered.get(url);
  if (cached && cached.expires > Date.now()) return cached.games;
  const active = pending.get(url);
  if (active) return active;

  const work = loadMonth(base, url, username.toLowerCase(), month).finally(() =>
    pending.delete(url)
  );
  pending.set(url, work);
  return work;
}

async function loadMonth(
  base: string,
  url: string,
  username: string,
  month: string
) {
  try {
    const response = await request(url);
    if (response.status !== 404) return await readGames(response);

    // A 404 can be an internal error, even when the month is listed.
    const failure = await response.json().catch(() => null);
    const index = await request(base + '/games/archives');
    if (index.status === 404) {
      const profile = await request(base);
      if (profile.status === 404) return null;
    }
    if (!index.ok) throw new Error('Unable to verify archive index');
    const { archives } = await index.json();
    const prefix = base + '/games/';
    if (
      !Array.isArray(archives) ||
      !archives.every(
        item =>
          typeof item === 'string' &&
          item.toLowerCase().startsWith(prefix) &&
          /^\d{4}\/(0[1-9]|1[0-2])$/.test(item.slice(prefix.length))
      )
    )
      throw new Error('Invalid archive index');
    if (
      failure?.code === 0 ||
      archives.some(item => item.toLowerCase() === url)
    )
      throw new Error('Monthly archive unavailable');
    return [];
  } catch (error) {
    if (error instanceof UpstreamError && error.code === 'RATE_LIMITED')
      throw error;
    let games: ArchivedGame[];
    try {
      games = await recover(url, username, month);
    } catch (cause) {
      throw new Error(`${error}: PGN recovery failed`, { cause });
    }
    if (games.length && month < new Date().toISOString().slice(0, 7)) {
      if (recovered.size >= 16)
        recovered.delete(recovered.keys().next().value!);
      recovered.set(url, { games, expires: Date.now() + 86400000 });
    }
    return games;
  }
}
