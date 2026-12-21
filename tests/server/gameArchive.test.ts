// @vitest-environment node
import { assert, expect, test, vi } from 'vitest';
import { createArchiveLoader } from '@/features/compare/hooks/useCompareArchive';
import type { Period } from '@/features/compare/periods';
import retry from '@/server/chesscom/fetchWithRetry';
import { compactGame } from '@/server/chesscom/gameDetails';
import { archiveGames } from '@/server/services/history';
import type { ApiError } from '@/server/api';
import type { HistoryResponse } from '@/types/api';
import type { ChessComGame } from '@/types/chessCom';
import {
  mockFetch,
  requestApi,
  resetServer,
  type Query
} from '../helpers/server';

const month = '2026-11';
const start = Date.UTC(2026, 10, 1) / 1000;
const end = Date.UTC(2026, 11, 1) / 1000;
const game = {
  end_time: start,
  rules: 'chess',
  rated: true,
  time_class: 'blitz',
  time_control: '180+2',
  white: { username: 'Example', rating: 1510, result: 'win' },
  black: { username: 'Rival', rating: 1540, result: 'resigned' }
};
const parse = (overrides: Partial<ChessComGame>) =>
  archiveGames(
    [compactGame({ ...game, ...overrides })],
    'EXample',
    month,
    end
  )[0];

test('archive keeps both colors and UTC boundary days, newest first', () => {
  const records = archiveGames(
    [
      { ...game, end_time: start - 1 },
      game,
      { ...game, end_time: end },
      {
        ...game,
        end_time: end - 1,
        time_class: 'rapid',
        white: game.black,
        black: game.white
      },
      { ...game, end_time: start + 86400, time_class: 'bullet' }
    ].map(compactGame),
    'eXample',
    month,
    end
  );
  expect(records.map(g => [g.timestamp, g.day, g.color, g.mode])).toStrictEqual(
    [
      [end - 1, 30, 'black', 'chess_rapid'],
      [start + 86400, 2, 'white', 'chess_bullet'],
      [start, 1, 'white', 'chess_blitz']
    ]
  );
  expect(records[0].outcome).toBe('win');
  expect(records[0].timeControl).toBe('180+2');
  expect(records[0].black).toStrictEqual({ username: 'Example', rating: 1510 });
  expect(records[0].white).toStrictEqual({ username: 'Rival', rating: 1540 });
});

test('archive omits ineligible, incomplete, unknown and unrelated games', () => {
  const invalid = [
    { rated: false },
    { rules: 'chess960' },
    { time_class: 'daily' },
    { end_time: NaN },
    { end_time: start + 1 },
    { white: { username: 'Example', result: 'unknown' } },
    { white: { username: 'Example2', result: 'win' } }
  ];
  expect(
    archiveGames(
      invalid.map(fields => compactGame({ ...game, ...fields })),
      'example',
      month,
      start
    )
  ).toStrictEqual([]);
});

test('finish describes the losing side or the player’s draw result', () => {
  for (const [result, finish] of [
    ['checkmated', 'Checkmate'],
    ['timeout', 'Timeout'],
    ['resigned', 'Resignation'],
    ['abandoned', 'Abandonment'],
    ['lose', undefined]
  ] as const) {
    const win = parse({ black: { ...game.black, result } });
    const loss = parse({
      black: { ...game.white, result },
      white: { ...game.black, result: 'win' }
    });
    expect([win.outcome, win.finish]).toStrictEqual(['win', finish]);
    expect([loss.outcome, loss.finish]).toStrictEqual(['loss', finish]);
  }

  for (const [result, finish] of [
    ['agreed', 'Agreement'],
    ['repetition', 'Repetition'],
    ['stalemate', 'Stalemate'],
    ['insufficient', 'Insufficient Material'],
    ['50move', '50-Move Rule'],
    ['timevsinsufficient', 'Timeout vs. Insufficient Material']
  ]) {
    const draw = parse({ white: { ...game.white, result } });
    expect([draw.outcome, draw.finish]).toStrictEqual(['draw', finish]);
  }
});

test('opening prefers metadata, Opening tag, opening URLs, then ECO code', () => {
  const eco = 'https://www.chess.com/openings/Sicilian-Defense-2.Nf3-d6';
  const tags =
    '[ECO "B20"]\n[ECOUrl "https://www.chess.com/openings/Other-Line"]';
  const pgn = tags + '\n[Opening "Smith-Morra Gambit"]';
  expect(parse({ opening: 'Main Line', pgn, eco }).opening).toBe('Main Line');
  expect(parse({ pgn, eco }).opening).toBe('Smith-Morra Gambit');
  expect(parse({ pgn: tags, eco }).opening).toBe('Sicilian Defense');
  expect(parse({ pgn: tags }).opening).toBe('Other Line');
  expect(parse({ pgn: '[ECO "B20"]' }).opening).toBe('B20');
});

test('Chess.com opening URLs can separate move notation with an ellipsis', () => {
  const eco =
    'https://www.chess.com/openings/Trompowsky-Attack...6.d5-Qb6-7.Bc1-e6-8.e4';
  expect(parse({ eco }).opening).toBe('Trompowsky Attack');
  expect(parse({ pgn: '[ECOUrl "' + eco + '"]' }).opening).toBe(
    'Trompowsky Attack'
  );
});

test('move count ignores clock annotations, black move numbers and comments', () => {
  const pgn =
    '[Date "2026.11.01"]\n\n1. e4 {[%clk 0:03:00.0]} 1... c5 ' +
    '2. Nf3 2... d6 {try 3. d4} 1-0 ; 99. comment';
  const record = parse({ pgn });
  expect(record.moves).toBe(2);
  expect(parse({ pgn: '1. e4 e5 2. Nf3 1-0' }).moves).toBe(2);
  expect(record).not.toHaveProperty('pgn');
  const bare = JSON.parse(JSON.stringify(parse({ time_control: undefined })));

  for (const field of ['opening', 'moves', 'timeControl', 'url']) {
    expect(bare).not.toHaveProperty(field);
  }
});

test('IDs prefer UUID, then a Chess.com live game URL, then a stable composite', () => {
  for (const url of [
    'https://chess.com/game/live/42',
    'https://www.chess.com/game/live/42'
  ]) {
    expect(parse({ url, uuid: 'unique' }).id).toBe('unique');
    expect(parse({ url }).id).toBe(url);
    expect(parse({ url }).url).toBe(url);
  }

  for (const url of [
    undefined,
    'http://chess.com/game/live/42',
    'https://chess.com.example/game/live/42',
    'https://chess.com/game/daily/42',
    'https://chess.com/game/live/abc',
    'https://chess.com/game/live/42?redirect=bad'
  ]) {
    const record = parse({ url });
    expect(record.url).toBeUndefined();
    expect(record.id).toBe(start + '-Example-Rival-chess_blitz');
  }
});

function archiveRequest(...responses: Response[]) {
  const calls: string[] = [];

  async function load() {
    resetServer();
    const upstream = await import('@/server/chesscom/fetchWithRetry');
    vi.spyOn(upstream, 'default').mockImplementation(async url => {
      calls.push(url);

      return responses.shift() ?? new Response(null, { status: 503 });
    });
    const { fetchGameArchive } = await import('@/server/services/history');

    return (await fetchGameArchive('example', month))?.games ?? null;
  }

  return { calls, load };
}

test('only a verified absent month is empty, and missing players stay distinct', async () => {
  const missing = () => new Response(null, { status: 404 });
  const empty = archiveRequest(missing(), Response.json({ archives: [] }));
  expect(await empty.load()).toStrictEqual([]);
  expect(empty.calls[1].endsWith('/games/archives')).toBeTruthy();
  expect(await archiveRequest(missing(), missing(), missing()).load()).toBe(
    null
  );
});

test('valid archives return compact games or an empty list without a profile request', async () => {
  vi.setSystemTime(end * 1000);

  for (const games of [[], [game]]) {
    const { calls, load } = archiveRequest(Response.json({ games }));
    expect(await load()).toStrictEqual(games.length ? [parse({})] : []);
    expect(calls).toHaveLength(1);
  }
});

test('archive and index failures and malformed payloads reject', async () => {
  const status = (status: number) => new Response(null, { status });
  await expect(archiveRequest(status(404), status(503)).load()).rejects.toThrow(
    /verify archive index/
  );

  for (const code of [429, 500]) {
    await expect(archiveRequest(status(code)).load()).rejects.toThrow(
      new RegExp(String(code))
    );
  }

  for (const body of [{}, { games: {} }, { games: null }]) {
    await expect(archiveRequest(Response.json(body)).load()).rejects.toThrow(
      /Invalid game archive/
    );
  }

  await expect(archiveRequest(new Response('{')).load()).rejects.toThrow(
    /SyntaxError/
  );
});

test('an archive timeout ends the retry loop immediately', async () => {
  const controller = new AbortController();
  const timeout = new DOMException('Timed out', 'TimeoutError');
  const fetch = mockFetch(async () => {
    controller.abort(timeout);

    throw timeout;
  });
  await expect(
    retry('archive', 2, 0, { signal: controller.signal })
  ).rejects.toBe(timeout);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('rate limits and network failures share one retry budget', async () => {
  const offline = async () => {
    throw new Error('offline');
  };

  const fetch = mockFetch(offline);
  fetch.mockImplementationOnce(async () => new Response(null, { status: 429 }));
  await expect(retry('archive', 2, 0)).rejects.toThrow(/offline/);
  expect(fetch).toHaveBeenCalledTimes(3);
});

test('retry returns a successful response after a transient rate limit', async () => {
  const success = Response.json({ games: [] });
  const fetch = mockFetch(async () => success);
  fetch.mockImplementationOnce(async () => new Response(null, { status: 429 }));
  expect(await retry('archive', 2, 0)).toBe(success);
  expect(fetch).toHaveBeenCalledTimes(2);
});

type ArchiveRows = { id: string }[] | null;

async function historyApi(
  fetchGameArchive: (
    username: string,
    month: string
  ) => Promise<ArchiveRows | undefined>
) {
  vi.useFakeTimers({ toFake: ['Date'], now: start * 1000 });
  const upstream = await import('@/server/chesscom/fetchWithRetry');
  vi.spyOn(upstream, 'default').mockImplementation(async url => {
    if (url.endsWith('/pgn')) throw new Error('Recovery unavailable');

    const match = url.match(/player\/([^/]+)\/games\/(\d{4})\/(\d{2})$/);

    if (!match) return new Response(null, { status: 404 });

    const [, username, year, number] = match;
    const games = await fetchGameArchive(username, year + '-' + number);

    if (!games) return new Response(null, { status: 404 });

    return Response.json({
      games: games.map(({ id }) => ({
        ...game,
        uuid: id,
        white: { ...game.white, username },
        end_time: Date.UTC(Number(year), Number(number) - 1, 1) / 1000
      }))
    });
  });
  const { default: handler } = await import('@/pages/api/history');

  return (query: Query, method = 'GET', remoteAddress = '127.0.0.1') =>
    requestApi<HistoryResponse | ApiError>(handler, query, {
      method,
      remoteAddress
    });
}

const query = { username: 'Example', month };

test('history API rejects unsupported methods and invalid queries before fetching', async () => {
  const fetch = vi.fn();
  const request = await historyApi(fetch);
  const post = await request(query, 'POST');
  expect(post.statusCode).toBe(405);
  expect(post.headers.Allow).toBe('GET');
  expect(post.headers['Cache-Control']).toBe('no-store');

  for (const username of [
    undefined,
    '',
    '   ',
    ['example'],
    'bad/name',
    'a'.repeat(101)
  ]) {
    expect((await request({ ...query, username })).statusCode).toBe(400);
  }

  for (const month of [
    undefined,
    ['2026-01'],
    '2026-1',
    '2026/01',
    '2025-13',
    '2026-00',
    '2026-12'
  ]) {
    expect((await request({ ...query, month })).statusCode).toBe(400);
  }

  expect(fetch).not.toHaveBeenCalled();
});

test('history API retries missing players and upstream errors, then caches empty months', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const responses = [null, new Error('offline'), []];
  const request = await historyApi(async () => {
    const result = responses.shift();

    if (result instanceof Error) throw result;

    return result;
  });

  for (const code of [404, 502]) {
    const res = await request(query);
    expect(res.statusCode).toBe(code);
    expect(res.headers['Cache-Control']).toBe('no-store');
    assert('code' in res.body);
    expect(res.body.code).toBe(
      code === 404 ? 'PLAYER_NOT_FOUND' : 'UPSTREAM_ERROR'
    );
    expect(res.body.message).toBeTruthy();
  }

  for (let i = 0; i < 2; i++) {
    const res = await request(query);
    expect(res.statusCode).toBe(200);
    expect(res.body).toStrictEqual({ games: [] });
  }
});

test('history API normalizes names and expires each player and month independently', async () => {
  const calls: string[][] = [];
  const request = await historyApi(async (username, month) => {
    calls.push([username, month]);

    return [{ id: String(calls.length) }];
  });
  const past = { ...query, month: '2026-10' };
  const current = await request({ ...query, username: ' EXAMPLE ' });
  expect(current.headers['Cache-Control']).toBe('private, max-age=300');
  expect((await request(past)).headers['Cache-Control']).toBe(
    'private, max-age=86400'
  );
  await request({ ...query, username: 'Other' });
  vi.advanceTimersByTime(299000);
  const hit = await request(query);
  expect(hit.body).toStrictEqual(current.body);
  expect(hit.headers['Cache-Control']).toBe('private, max-age=1');
  vi.advanceTimersByTime(1000);
  expect((await request(query)).body).toMatchObject({ games: [{ id: '4' }] });
  expect((await request(past)).headers['Cache-Control']).toBe(
    'private, max-age=86100'
  );
  vi.advanceTimersByTime(86100000);
  expect((await request(past)).body).toMatchObject({ games: [{ id: '5' }] });
  expect(calls).toStrictEqual([
    ['example', month],
    ['example', past.month],
    ['other', month],
    ['example', month],
    ['example', past.month]
  ]);
});

test('history API caches 32 archives and evicts the oldest entry', async () => {
  const fetch = vi.fn(async () => []);
  const request = await historyApi(fetch);
  const load = (i: number) => request({ username: 'player' + i, month });

  for (let i = 0; i < 32; i++) await load(i);

  await load(0);
  expect(fetch).toHaveBeenCalledTimes(32);
  await load(32);
  await load(1);
  expect(fetch).toHaveBeenCalledTimes(33);
  await load(0);
  expect(fetch).toHaveBeenCalledTimes(34);
});

test('internal errors, malformed indexes and empty PGNs cannot confirm inactivity', async () => {
  for (const [body, archives] of [
    [{ code: 0, message: 'An internal error has occurred.' }, []],
    [{}, ['https://api.chess.com/pub/player/another/games/2026/11']],
    [{}, ['https://api.chess.com/pub/player/example/games/2026/11']]
  ]) {
    const request = archiveRequest(
      Response.json(body, { status: 404 }),
      Response.json({ archives }),
      new Response('')
    );
    await expect(request.load()).rejects.toThrow(/PGN recovery failed/);
    expect(request.calls.at(-1)?.endsWith('/pgn')).toBeTruthy();
  }
});

test('rate limits stop recovery without extra archive requests', async () => {
  const request = archiveRequest(new Response(null, { status: 429 }));
  await expect(request.load()).rejects.toThrow(/429/);
  expect(request.calls).toHaveLength(1);
});

test('shared archive failures release slots in order and allow a fresh retry', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const calls: (PromiseWithResolvers<ArchiveRows> & { username: string })[] =
    [];
  const request = await historyApi(async username => {
    const pending = Promise.withResolvers<ArchiveRows>();
    calls.push({ username, ...pending });

    return pending.promise;
  });
  const load = (username: string) => request({ username, month });
  const first = Promise.all([load('One'), load(' ONE ')]);
  const second = load('two');
  const third = Promise.all([load('three'), load('Three')]);
  const fourth = load('four');
  expect(calls.map(c => c.username)).toStrictEqual(['one', 'two']);

  calls[0].reject(new Error('offline'));
  // The 404 index check and the PGN fallback also queue behind these loads.
  calls[1].resolve(null);
  await new Promise(resolve => setImmediate(resolve));
  expect(calls.map(c => c.username)).toStrictEqual([
    'one',
    'two',
    'three',
    'four'
  ]);
  calls[2].resolve([{ id: 'shared' }]);
  calls[3].resolve([]);

  for (const res of await first) {
    expect(res.statusCode).toBe(502);
    expect(res.headers['Cache-Control']).toBe('no-store');
  }

  expect((await second).statusCode).toBe(404);

  for (const res of await third)
    expect(res.body).toMatchObject({ games: [{ id: 'shared' }] });

  await fourth;

  const retry = load('one');
  expect(calls).toHaveLength(5);
  calls[4].resolve([]);
  expect((await retry).statusCode).toBe(200);
});

test.each([
  { scenario: 'the same player', shared: true },
  { scenario: 'different players', shared: false }
])(
  'ten Compare sessions expand to a year for $scenario',
  async ({ shared }) => {
    const calls: string[] = [];
    let active = 0;
    let peak = 0;
    const request = await historyApi(async (username, month) => {
      calls.push(username + '/' + month);
      peak = Math.max(peak, ++active);
      await new Promise(resolve => setImmediate(resolve));
      active--;

      return [];
    });
    const client = mockFetch(async url => {
      const query = new URL(url, 'https://example.org').searchParams;
      const res = await request(
        Object.fromEntries(query),
        'GET',
        '192.0.2.' + (client.mock.calls.length % 10)
      );

      return Response.json(res.body, { status: res.statusCode });
    });

    const sessions = Array.from({ length: 10 }, (_, i) => {
      const load = createArchiveLoader();
      const username = shared ? 'example' : 'player' + i;

      return (period: Period) =>
        load(username, period, new AbortController().signal);
    });

    async function select(period: Period) {
      const results = await Promise.all(sessions.map(load => load(period)));

      for (const result of results) expect(result).toStrictEqual({ games: [] });
    }

    await select(90);
    expect(calls).toHaveLength(shared ? 4 : 40);
    calls.length = 0;
    peak = 0;
    await select('1y');
    expect(calls).toHaveLength(shared ? 9 : 90);
    expect(new Set(calls).size).toBe(calls.length);
    expect(peak).toBe(shared ? 1 : 2);
    await select(30);
    await select('1y');
    expect(client).toHaveBeenCalledTimes(130);
  }
);
