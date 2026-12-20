import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTs, responseRecorder } from './helpers.mjs';

const { archiveGames } = loadTs('src/server/services/history.ts');
const { compactGame } = loadTs('src/server/chesscom/gameDetails.ts');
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
const parse = overrides =>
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
  assert.deepEqual(
    records.map(g => [g.timestamp, g.day, g.color, g.mode]),
    [
      [end - 1, 30, 'black', 'chess_rapid'],
      [start + 86400, 2, 'white', 'chess_bullet'],
      [start, 1, 'white', 'chess_blitz']
    ]
  );
  assert.equal(records[0].outcome, 'win');
  assert.equal(records[0].timeControl, '180+2');
  assert.deepEqual(records[0].black, { username: 'Example', rating: 1510 });
  assert.deepEqual(records[0].white, { username: 'Rival', rating: 1540 });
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
  assert.deepEqual(
    archiveGames(
      invalid.map(fields => compactGame({ ...game, ...fields })),
      'example',
      month,
      start
    ),
    []
  );
});

test('finish describes the losing side or the player’s draw result', () => {
  for (const [result, finish] of [
    ['checkmated', 'Checkmate'],
    ['timeout', 'Timeout'],
    ['resigned', 'Resignation'],
    ['abandoned', 'Abandonment'],
    ['lose', undefined]
  ]) {
    const win = parse({ black: { ...game.black, result } });
    const loss = parse({
      black: { ...game.white, result },
      white: { ...game.black, result: 'win' }
    });
    assert.deepEqual([win.outcome, win.finish], ['win', finish]);
    assert.deepEqual([loss.outcome, loss.finish], ['loss', finish]);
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
    assert.deepEqual([draw.outcome, draw.finish], ['draw', finish]);
  }
});

test('opening prefers metadata, Opening tag, opening URLs, then ECO code', () => {
  const eco = 'https://www.chess.com/openings/Sicilian-Defense-2.Nf3-d6';
  const tags =
    '[ECO "B20"]\n[ECOUrl "https://www.chess.com/openings/Other-Line"]';
  const pgn = tags + '\n[Opening "Smith-Morra Gambit"]';
  assert.equal(parse({ opening: 'Main Line', pgn, eco }).opening, 'Main Line');
  assert.equal(parse({ pgn, eco }).opening, 'Smith-Morra Gambit');
  assert.equal(parse({ pgn: tags, eco }).opening, 'Sicilian Defense');
  assert.equal(parse({ pgn: tags }).opening, 'Other Line');
  assert.equal(parse({ pgn: '[ECO "B20"]' }).opening, 'B20');
});

test('Chess.com opening URLs can separate move notation with an ellipsis', () => {
  const eco =
    'https://www.chess.com/openings/Trompowsky-Attack...6.d5-Qb6-7.Bc1-e6-8.e4';
  assert.equal(parse({ eco }).opening, 'Trompowsky Attack');
  assert.equal(
    parse({ pgn: '[ECOUrl "' + eco + '"]' }).opening,
    'Trompowsky Attack'
  );
});

test('move count ignores clock annotations, black move numbers and comments', () => {
  const pgn =
    '[Date "2026.11.01"]\n\n1. e4 {[%clk 0:03:00.0]} 1... c5 ' +
    '2. Nf3 2... d6 {try 3. d4} 1-0 ; 99. comment';
  const record = parse({ pgn });
  assert.equal(record.moves, 2);
  assert.equal(parse({ pgn: '1. e4 e5 2. Nf3 1-0' }).moves, 2);
  assert.ok(!('pgn' in record));
  const bare = JSON.parse(JSON.stringify(parse({ time_control: undefined })));

  for (const field of ['opening', 'moves', 'timeControl', 'url']) {
    assert.ok(!(field in bare));
  }
});

test('IDs prefer UUID, then a Chess.com live game URL, then a stable composite', () => {
  for (const url of [
    'https://chess.com/game/live/42',
    'https://www.chess.com/game/live/42'
  ]) {
    assert.equal(parse({ url, uuid: 'unique' }).id, 'unique');
    assert.equal(parse({ url }).id, url);
    assert.equal(parse({ url }).url, url);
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
    assert.equal(record.url, undefined);
    assert.equal(record.id, start + '-Example-Rival-chess_blitz');
  }
});

function archiveRequest(...responses) {
  const calls = [];
  const { fetchGameArchive } = loadTs('src/server/services/history.ts', {
    '@/server/chesscom/fetchWithRetry': async url => {
      calls.push(url);

      return responses.shift() ?? new Response(null, { status: 503 });
    }
  });

  return {
    calls,
    load: async () => (await fetchGameArchive('example', month))?.games ?? null
  };
}

test('only a verified absent month is empty, and missing players stay distinct', async () => {
  const missing = () => new Response(null, { status: 404 });
  const empty = archiveRequest(missing(), Response.json({ archives: [] }));
  assert.deepEqual(await empty.load(), []);
  assert.ok(empty.calls[1].endsWith('/games/archives'));
  assert.equal(
    await archiveRequest(missing(), missing(), missing()).load(),
    null
  );
});

test('valid archives return compact games or an empty list without a profile request', async t => {
  t.mock.method(Date, 'now', () => end * 1000);

  for (const games of [[], [game]]) {
    const { calls, load } = archiveRequest(Response.json({ games }));
    assert.deepEqual(await load(), games.length ? [parse({})] : []);
    assert.equal(calls.length, 1);
  }
});

test('archive and index failures and malformed payloads reject', async () => {
  const status = status => new Response(null, { status });
  await assert.rejects(
    archiveRequest(status(404), status(503)).load(),
    /verify archive index/
  );

  for (const code of [429, 500]) {
    await assert.rejects(
      archiveRequest(status(code)).load(),
      new RegExp(String(code))
    );
  }

  for (const body of [{}, { games: {} }, { games: null }]) {
    await assert.rejects(
      archiveRequest(Response.json(body)).load(),
      /Invalid game archive/
    );
  }

  await assert.rejects(archiveRequest(new Response('{')).load(), /SyntaxError/);
});

test('an archive timeout ends the retry loop immediately', async t => {
  const retry = loadTs('src/server/chesscom/fetchWithRetry.ts').default;
  const controller = new AbortController();
  const timeout = new DOMException('Timed out', 'TimeoutError');
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    controller.abort(timeout);

    throw timeout;
  });
  await assert.rejects(
    retry('archive', 2, 0, { signal: controller.signal }),
    timeout
  );
  assert.equal(fetch.mock.callCount(), 1);
});

test('rate limits and network failures share one retry budget', async t => {
  const retry = loadTs('src/server/chesscom/fetchWithRetry.ts').default;

  const offline = async () => {
    throw new Error('offline');
  };

  const fetch = t.mock.method(globalThis, 'fetch', offline);
  fetch.mock.mockImplementationOnce(
    async () => new Response(null, { status: 429 })
  );
  await assert.rejects(retry('archive', 2, 0), /offline/);
  assert.equal(fetch.mock.callCount(), 3);
});

test('retry returns a successful response after a transient rate limit', async t => {
  const retry = loadTs('src/server/chesscom/fetchWithRetry.ts').default;
  const success = Response.json({ games: [] });
  const fetch = t.mock.method(globalThis, 'fetch', async () => success);
  fetch.mock.mockImplementationOnce(
    async () => new Response(null, { status: 429 })
  );
  assert.equal(await retry('archive', 2, 0), success);
  assert.equal(fetch.mock.callCount(), 2);
});

function historyApi(t, fetchGameArchive) {
  t.mock.timers.enable({ apis: ['Date'], now: start * 1000 });
  const handler = loadTs('src/pages/api/history.ts', {
    '@/server/chesscom/fetchWithRetry': async url => {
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
    }
  }).default;

  return async (query, method = 'GET', remoteAddress = '127.0.0.1') => {
    const res = responseRecorder();
    await handler({ method, query, socket: { remoteAddress } }, res);

    return res;
  };
}

const query = { username: 'Example', month };

test('history API rejects unsupported methods and invalid queries before fetching', async t => {
  const fetch = t.mock.fn();
  const request = historyApi(t, fetch);
  const post = await request(query, 'POST');
  assert.equal(post.statusCode, 405);
  assert.equal(post.headers.Allow, 'GET');
  assert.equal(post.headers['Cache-Control'], 'no-store');

  for (const username of [
    undefined,
    '',
    '   ',
    ['example'],
    'bad/name',
    'a'.repeat(101)
  ]) {
    assert.equal((await request({ ...query, username })).statusCode, 400);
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
    assert.equal((await request({ ...query, month })).statusCode, 400);
  }

  assert.equal(fetch.mock.callCount(), 0);
});

test('history API retries missing players and upstream errors, then caches empty months', async t => {
  t.mock.method(console, 'error', () => {});
  const responses = [null, new Error('offline'), []];
  const request = historyApi(t, async () => {
    const result = responses.shift();

    if (result instanceof Error) throw result;

    return result;
  });

  for (const code of [404, 502]) {
    const res = await request(query);
    assert.equal(res.statusCode, code);
    assert.equal(res.headers['Cache-Control'], 'no-store');
    assert.equal(
      res.body.code,
      code === 404 ? 'PLAYER_NOT_FOUND' : 'UPSTREAM_ERROR'
    );
    assert.ok(res.body.message);
  }

  for (let i = 0; i < 2; i++) {
    const res = await request(query);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, { games: [] });
  }
});

test('history API normalizes names and expires each player and month independently', async t => {
  const calls = [];
  const request = historyApi(t, async (username, month) => {
    calls.push([username, month]);

    return [{ id: String(calls.length) }];
  });
  const past = { ...query, month: '2026-10' };
  const current = await request({ ...query, username: ' EXAMPLE ' });
  assert.equal(current.headers['Cache-Control'], 'private, max-age=300');
  assert.equal(
    (await request(past)).headers['Cache-Control'],
    'private, max-age=86400'
  );
  await request({ ...query, username: 'Other' });
  t.mock.timers.tick(299000);
  const hit = await request(query);
  assert.deepEqual(hit.body, current.body);
  assert.equal(hit.headers['Cache-Control'], 'private, max-age=1');
  t.mock.timers.tick(1000);
  assert.equal((await request(query)).body.games[0].id, '4');
  assert.equal(
    (await request(past)).headers['Cache-Control'],
    'private, max-age=86100'
  );
  t.mock.timers.tick(86100000);
  assert.equal((await request(past)).body.games[0].id, '5');
  assert.deepEqual(calls, [
    ['example', month],
    ['example', past.month],
    ['other', month],
    ['example', month],
    ['example', past.month]
  ]);
});

test('history API caches 32 archives and evicts the oldest entry', async t => {
  const fetch = t.mock.fn(async () => []);
  const request = historyApi(t, fetch);
  const load = i => request({ username: 'player' + i, month });

  for (let i = 0; i < 32; i++) await load(i);

  await load(0);
  assert.equal(fetch.mock.callCount(), 32);
  await load(32);
  await load(1);
  assert.equal(fetch.mock.callCount(), 33);
  await load(0);
  assert.equal(fetch.mock.callCount(), 34);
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
    await assert.rejects(request.load(), /PGN recovery failed/);
    assert.ok(request.calls.at(-1).endsWith('/pgn'));
  }
});

test('rate limits stop recovery without extra archive requests', async () => {
  const request = archiveRequest(new Response(null, { status: 429 }));
  await assert.rejects(request.load(), /429/);
  assert.equal(request.calls.length, 1);
});

test('shared archive failures release slots in order and allow a fresh retry', async t => {
  t.mock.method(console, 'error', () => {});
  const calls = [];
  const request = historyApi(t, async username => {
    const { promise, resolve, reject } = Promise.withResolvers();
    calls.push({ username, resolve, reject });

    return promise;
  });
  const load = username => request({ username, month });
  const first = Promise.all([load('One'), load(' ONE ')]);
  const second = load('two');
  const third = Promise.all([load('three'), load('Three')]);
  const fourth = load('four');
  assert.deepEqual(
    calls.map(c => c.username),
    ['one', 'two']
  );

  calls[0].reject(new Error('offline'));
  // The 404 index check and the PGN fallback also queue behind these loads.
  calls[1].resolve(null);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(
    calls.map(c => c.username),
    ['one', 'two', 'three', 'four']
  );
  calls[2].resolve([{ id: 'shared' }]);
  calls[3].resolve([]);

  for (const res of await first) {
    assert.equal(res.statusCode, 502);
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }

  assert.equal((await second).statusCode, 404);

  for (const res of await third) assert.equal(res.body.games[0].id, 'shared');

  await fourth;

  const retry = load('one');
  assert.equal(calls.length, 5);
  calls[4].resolve([]);
  assert.equal((await retry).statusCode, 200);
});

for (const shared of [true, false]) {
  const scenario = shared ? 'the same player' : 'different players';
  test('ten Compare sessions expand to a year for ' + scenario, async t => {
    const calls = [];
    let active = 0;
    let peak = 0;
    const request = historyApi(t, async (username, month) => {
      calls.push(username + '/' + month);
      peak = Math.max(peak, ++active);
      await new Promise(resolve => setImmediate(resolve));
      active--;

      return [];
    });
    const client = t.mock.method(globalThis, 'fetch', async url => {
      const query = new URL(url, 'https://example.org').searchParams;
      const res = await request(
        Object.fromEntries(query),
        'GET',
        '192.0.2.' + (client.mock.callCount() % 10)
      );

      return Response.json(res.body, { status: res.statusCode });
    });
    const { createArchiveLoader } = loadTs(
      'src/features/compare/hooks/useCompareArchive.ts'
    );
    const sessions = Array.from({ length: 10 }, (_, i) => {
      const load = createArchiveLoader();
      const username = shared ? 'example' : 'player' + i;

      return period => load(username, period, new AbortController().signal);
    });

    async function select(period) {
      const results = await Promise.all(sessions.map(load => load(period)));

      for (const result of results) assert.deepEqual(result, { games: [] });
    }

    await select(90);
    assert.equal(calls.length, shared ? 4 : 40);
    calls.length = 0;
    peak = 0;
    await select('1y');
    assert.equal(calls.length, shared ? 9 : 90);
    assert.equal(new Set(calls).size, calls.length);
    assert.equal(peak, shared ? 1 : 2);
    await select(30);
    await select('1y');
    assert.equal(client.mock.callCount(), 130);
  });
}
