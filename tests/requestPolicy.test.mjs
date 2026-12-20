import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTs, responseRecorder } from './helpers.mjs';

const now = Date.UTC(2026, 0, 5, 12);
const month = '2026-01';
const game = {
  end_time: now / 1000 - 60,
  time_class: 'blitz',
  rules: 'chess',
  rated: true,
  white: { username: 'Example', rating: 1500, result: 'win' },
  black: { username: 'Other', rating: 1400, result: 'resigned' },
  pgn: '[Opening "Test Opening"]\n\n1. e4 e5 2. Nf3'
};

function opponentPgn(length) {
  return Array.from(
    { length },
    (_, i) =>
      `[Event "Live Chess"]\n[White "Example"]\n[Black "op${i}"]\n[Link "https://www.chess.com/game/live/${i}"]`
  ).join('\n');
}

function server(t) {
  t.mock.timers.enable({ apis: ['Date'], now });
  const runtime = Object.create(globalThis);
  const firebase = {
    getPlayer: t.mock.fn(async () => null),
    getCachedPerformance: t.mock.fn(async () => null),
    cachePlayer: t.mock.fn(async () => {}),
    cachePerformance: t.mock.fn(async () => {})
  };
  const info = t.mock.method(console, 'info', () => {});
  const routes = {};

  async function request(
    name,
    query = {},
    address = '192.0.2.1',
    headers = {}
  ) {
    const handler = (routes[name] ??= loadTs(
      'src/pages/api/' + name + '.ts',
      {
        '@/server/cache/profiles': firebase,
        '@/server/cache/performance': firebase
      },
      runtime
    ).default);
    const res = responseRecorder();
    await handler(
      {
        method: 'GET',
        query: { username: 'Example', ...query },
        socket: { remoteAddress: address },
        headers
      },
      res
    );

    return res;
  }

  return { request, info, firebase };
}

test('Overview skips saved history reads and writes on cold and warm visits with only recent games', async t => {
  const { request, firebase } = server(t);
  firebase.getCachedRatingPages = t.mock.fn(async () => []);
  const chess = t.mock.method(globalThis, 'fetch', async url =>
    url.endsWith('/archives')
      ? Response.json({ archives: [url.replace('archives', '2026/01')] })
      : Response.json({ games: [game] })
  );
  const cold = await request('performance', { saved: '1' });
  assert.equal(cold.statusCode, 200);
  assert.deepEqual(cold.body.saved, []);
  assert.equal(cold.body.hasOlderArchives, false);
  assert.equal(cold.body.winStreaks.chess_blitz.current, 1);
  const summary = firebase.cachePerformance.mock.calls[0].arguments[1];
  firebase.getCachedPerformance.mock.mockImplementation(async () => summary);
  const warm = await request('performance', { saved: '1' });
  assert.deepEqual(warm.body, cold.body);
  assert.match(warm.headers['Cache-Control'], /private, max-age=3600/);
  assert.equal(chess.mock.callCount(), 2);
  assert.equal(firebase.getCachedRatingPages.mock.callCount(), 0);
  assert.equal(firebase.cachePerformance.mock.callCount(), 1);
});

test('older games or an unavailable index start one saved read before monthly downloads', async t => {
  for (const available of [true, false]) {
    await t.test(available ? 'older game' : 'missing index', async t => {
      const { request, firebase } = server(t);
      const calls = [];

      firebase.getCachedRatingPages = async () => {
        calls.push('saved');

        return [
          {
            before: '2025-01',
            ratings: { chess_rapid: [], chess_blitz: [], chess_bullet: [] }
          }
        ];
      };

      t.mock.method(globalThis, 'fetch', async url => {
        if (url.endsWith('/archives')) {
          calls.push('index');

          return Response.json(
            available ? { archives: [url.replace('archives', '2024/12')] } : {}
          );
        }

        calls.push('month');

        return Response.json({ games: [] });
      });
      const cold = await request('performance', { saved: '1' });
      assert.equal(cold.statusCode, 200);
      assert.equal(cold.body.hasOlderArchives, available ? true : undefined);
      assert.equal(cold.body.saved[0].before, '2025-01');
      assert.deepEqual(calls.slice(0, 3), ['index', 'saved', 'month']);
      assert.equal(calls.filter(call => call === 'saved').length, 1);
    });
  }
});

test('streaks, performance and History share a cold year, including compact PGN details', async t => {
  const { request } = server(t);
  const months = [];
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('/stats')) return Response.json({});

    if (url.endsWith('/example'))
      return Response.json({ username: 'Example', url });

    if (url.endsWith('/archives')) {
      const archives = Array.from({ length: 13 }, (_, i) =>
        url.replace(
          'archives',
          new Date(Date.UTC(2026, -i, 1))
            .toISOString()
            .slice(0, 7)
            .replace('-', '/')
        )
      );

      return Response.json({ archives });
    }

    months.push(url.slice(-7));
    const [year, number] = url.slice(-7).split('/').map(Number);

    return Response.json({
      games: [
        url.endsWith('2026/01')
          ? game
          : {
              ...game,
              end_time: Date.UTC(year, number - 1, 1) / 1000,
              rated: false
            }
      ]
    });
  });
  const profile = await request('profile');
  assert.equal('winStreaks' in profile.body, false);
  assert.equal(months.length, 0);
  const cold = await request('performance');
  assert.equal(cold.body.winStreaks.chess_blitz.current, 1);
  assert.equal(cold.body.periods['7'].chess_blitz.record.win, 1);
  assert.equal(months.length, 13);
  assert.equal(new Set(months).size, 13);
  t.mock.timers.tick(299000);
  const history = await request('history', { month, username: ' EXAMPLE ' });
  assert.equal(history.headers['Cache-Control'], 'private, max-age=1');
  assert.equal(history.body.games[0].opening, 'Test Opening');
  assert.equal(history.body.games[0].moves, 2);
  assert.ok(!('pgn' in history.body.games[0]));
  const warm = await request('performance');
  assert.deepEqual(warm.body.ratings, cold.body.ratings);
  assert.equal(months.length, 13);
  t.mock.timers.tick(1000);
  await request('performance');
  assert.deepEqual(months.slice(13), ['2026/01']);
});

test('the same client is limited across routes before Firestore and recovers next minute', async t => {
  const { request, firebase } = server(t);
  const previous = process.env.VERCEL;
  process.env.VERCEL = '0';
  t.after(() => {
    if (previous === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previous;
  });
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ games: [] })
  );

  for (let i = 0; i < 60; i++) {
    const res = await request('history', { month }, undefined, {
      'x-forwarded-for': '192.0.2.' + i,
      'x-vercel-forwarded-for': '192.0.2.' + i
    });
    assert.equal(res.statusCode, 200);
  }

  t.mock.timers.tick(15000);

  for (const name of ['performance', 'profile', 'history']) {
    const res = await request(name, { month });
    assert.equal(res.statusCode, 429);
    assert.equal(res.body.code, 'RATE_LIMITED');
    assert.equal(res.headers['Retry-After'], 45);
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }

  assert.equal(firebase.getPlayer.mock.callCount(), 0);
  assert.equal(firebase.getCachedPerformance.mock.callCount(), 0);
  assert.equal(
    (await request('history', { month }, '192.0.2.2')).statusCode,
    200
  );
  t.mock.timers.tick(45000);
  assert.equal((await request('history', { month })).statusCode, 200);
  assert.equal(fetch.mock.callCount(), 1);
});

test('an upstream cooldown stops retries and PGN recovery, then permits a fresh lookup', async t => {
  const { request } = server(t);
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ games: [] })
  );
  fetch.mock.mockImplementationOnce(
    async () =>
      new Response(null, { status: 429, headers: { 'Retry-After': '120' } })
  );
  const failed = await request('history', { month });
  assert.equal(failed.statusCode, 429);
  assert.equal(failed.headers['Retry-After'], 120);
  assert.equal(failed.headers['Cache-Control'], 'no-store');
  assert.equal(fetch.mock.callCount(), 1);
  t.mock.timers.tick(120000);
  assert.equal((await request('history', { month })).statusCode, 200);
  assert.equal(fetch.mock.callCount(), 2);
});

test('cold years consume the shared attempt budget and log counts without identifying players', async t => {
  const { request, info, firebase } = server(t);
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ games: [] })
  );

  for (let i = 0; i < 25; i++) {
    const res = await request('performance', { username: 'player' + i });
    assert.equal(res.statusCode, 200);
  }

  assert.deepEqual(info.mock.calls[0].arguments[1], {
    route: 'performance',
    attempts: 14,
    durationMs: 0,
    status: 200
  });
  assert.equal((await request('performance')).statusCode, 429);
  assert.equal(fetch.mock.callCount(), 360);
  assert.equal(firebase.cachePerformance.mock.callCount(), 25);
  assert.equal((await request('history', { month })).statusCode, 429);
  assert.equal(fetch.mock.callCount(), 360);
});

test('a full 50-opponent recovery fits but repeated recovery is capped per lookup', async t => {
  const { request, firebase } = server(t);
  const pgn = opponentPgn(50);
  const fetch = t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('/pgn')) return new Response(pgn);

    if (url.includes('/example/')) return new Response(null, { status: 503 });

    const [, id, year, number] = url.match(/op(\d+)\/games\/(\d+)\/(\d+)/);

    return Response.json({
      games: [
        {
          ...game,
          uuid: id,
          end_time: Date.UTC(+year, +number - 1, 1) / 1000,
          black: { ...game.black, username: 'op' + id }
        }
      ]
    });
  });
  const res = await request('performance', { recover: '1' });
  assert.equal(res.statusCode, 429);
  assert.equal(fetch.mock.callCount(), 80);
  assert.equal(firebase.cachePerformance.mock.callCount(), 0);
  const recovered = await request('history', { month });
  assert.equal(recovered.body.games.length, 50);
  assert.equal(fetch.mock.callCount(), 80);
});

test('profile and stats hold the two slots through body reads while shared archive requests queue', async t => {
  const { request } = server(t);
  const gate = Promise.withResolvers();
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);

    if (url.includes('/games/')) return Response.json({ games: [] });

    return {
      ok: true,
      json: async () => {
        await gate.promise;

        return url.endsWith('/stats') ? {} : { username: 'Example', url };
      }
    };
  });
  const profile = request('profile');
  await new Promise(resolve => setImmediate(resolve));
  const history = request('history', { month });
  const performance = request('performance');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 2);
  gate.resolve();

  for (const res of await Promise.all([profile, history, performance]))
    assert.equal(res.statusCode, 200);

  assert.equal(calls.length, 16);
  assert.equal(new Set(calls).size, 16);
});

test('overflow is rejected and a cancelled waiter frees its place in the queue', async t => {
  const { requestChess } = loadTs('src/server/chesscom/client.ts');
  const gate = Promise.withResolvers();
  const fetch = t.mock.method(globalThis, 'fetch', async () => {
    await gate.promise;

    return Response.json({});
  });
  const load = signal =>
    requestChess('archive', response => response.json(), signal);
  const running = [load(), load()];
  const controller = new AbortController();
  const waiting = load(controller.signal);
  const others = Array.from({ length: 31 }, () => load());
  await assert.rejects(load(), { code: 'RATE_LIMITED' });
  controller.abort(new DOMException('Timeout', 'TimeoutError'));
  await assert.rejects(waiting, { name: 'TimeoutError' });
  const replacement = load();
  assert.equal(fetch.mock.callCount(), 2);
  gate.resolve();
  await Promise.all([...running, ...others, replacement]);
  assert.equal(fetch.mock.callCount(), 34);
});

test('oversized months are served without evicting existing cached data', async t => {
  const { cachedMonth } = loadTs('src/server/cache/archives.ts');
  const small = t.mock.fn(async () => [game]);
  const large = t.mock.fn(async () => [
    { ...game, opening: 'x'.repeat(12 * 1024 * 1024) }
  ]);
  await cachedMonth('small', month, small);

  for (let i = 0; i < 2; i++) {
    const result = await cachedMonth('large', month, large);
    assert.equal(result.games.length, 1);
  }

  await cachedMonth('small', month, small);
  assert.equal(small.mock.callCount(), 1);
  assert.equal(large.mock.callCount(), 2);
});

test('a 51-opponent PGN fails before verification and leaves no cached month', async t => {
  const { request } = server(t);
  t.mock.method(console, 'error', () => {});
  const pgn = opponentPgn(51);
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ games: [] })
  );
  fetch.mock.mockImplementationOnce(
    async () => new Response(null, { status: 503 })
  );
  fetch.mock.mockImplementationOnce(async () => new Response(pgn));
  assert.equal((await request('history', { month })).statusCode, 502);
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal((await request('history', { month })).statusCode, 200);
  assert.equal(fetch.mock.callCount(), 3);
});

test('a transient monthly error gets a fresh JSON read before any expensive recovery', async t => {
  const { request, firebase } = server(t);
  t.mock.method(console, 'error', () => {});
  const prefix = 'https://api.chess.com/pub/player/example/games/';
  const calls = [];
  let first = true;
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url.slice(prefix.length));

    if (url.endsWith('/archives'))
      return Response.json({
        archives: [prefix + '2025/12', prefix + '2026/01']
      });

    if (url.endsWith('2025/12') && first) {
      first = false;

      return new Response(null, { status: 503 });
    }

    return Response.json({
      games: [
        url.endsWith('2025/12')
          ? { ...game, end_time: Date.UTC(2025, 11, 30) / 1000 }
          : game
      ]
    });
  });
  const failed = await request('performance');
  assert.equal(failed.statusCode, 502);
  assert.equal(failed.headers['Cache-Control'], 'no-store');
  assert.equal(firebase.cachePerformance.mock.callCount(), 0);
  assert.deepEqual(calls, ['archives', '2026/01', '2025/12']);
  const complete = await request('performance', { recover: '1' });
  assert.equal(complete.statusCode, 200);
  assert.equal(complete.body.winStreaks.chess_blitz.current, 2);
  assert.equal(complete.body.periods['365'].chess_blitz.record.win, 2);
  assert.equal(firebase.cachePerformance.mock.callCount(), 1);
  assert.deepEqual(calls.slice(3), ['archives', '2025/12']);
});

test('an index entry invalidates an empty month, and an unverified month never becomes a zero', async t => {
  const { request, firebase } = server(t);
  t.mock.method(console, 'error', () => {});
  const url = 'https://api.chess.com/pub/player/example/games/2026/01';
  let games = [];
  t.mock.method(globalThis, 'fetch', async path => {
    if (path.endsWith('/archives')) return Response.json({ archives: [url] });

    if (path.endsWith('/pgn')) return new Response('');

    return Response.json({ games });
  });
  assert.deepEqual((await request('history', { month })).body.games, []);

  for (const query of [{}, { recover: '1' }]) {
    const res = await request('performance', query);
    assert.equal(res.statusCode, 502);
    assert.equal(firebase.cachePerformance.mock.callCount(), 0);
  }

  games = [game];
  const res = await request('performance');
  assert.equal(res.body.winStreaks.chess_blitz.current, 1);
  assert.equal(firebase.cachePerformance.mock.callCount(), 1);
});

test('historical ratings survive a listed empty month only after an empty PGN confirms it', async t => {
  const { request, firebase } = server(t);
  t.mock.method(console, 'error', () => {});
  const prefix = 'https://api.chess.com/pub/player/example/games/';
  const before = '2023-12';
  const january = {
    ...game,
    time_class: 'rapid',
    end_time: Date.UTC(2023, 0, 5) / 1000
  };
  const december = { ...january, end_time: Date.UTC(2022, 11, 5) / 1000 };
  let games = [];
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    const path = url.slice(prefix.length);
    calls.push(path);

    if (path === 'archives')
      return Response.json({
        archives: [prefix + '2022/12', prefix + '2023/01']
      });

    if (path === '2023/01') return Response.json({ games: [january] });

    if (path === '2022/12/pgn') return new Response('');

    assert.equal(path, '2022/12');

    return Response.json({ games });
  });

  const first = await request('performance', { before });
  assert.equal(first.statusCode, 502);
  assert.deepEqual(calls, ['archives', '2023/01', '2022/12']);

  const retry = await request('performance', { before, recover: '1' });
  assert.equal(retry.statusCode, 200);
  assert.deepEqual(calls.slice(3), ['archives', '2022/12', '2022/12/pgn']);
  assert.deepEqual(retry.body.chess_rapid, [
    { time: january.end_time, rating: 1500 }
  ]);
  assert.equal(retry.headers['Cache-Control'], 'no-store');
  assert.equal(firebase.cachePerformance.mock.callCount(), 0);

  games = [december];
  const corrected = await request('performance', { before });
  assert.deepEqual(
    corrected.body.chess_rapid.map(point => point.time),
    [december.end_time, january.end_time]
  );
  assert.match(corrected.headers['Cache-Control'], /immutable/);
  assert.equal(firebase.cachePerformance.mock.callCount(), 1);
});

test('historical recovery still rejects missing, invalid or unverified games', async t => {
  const { request, firebase } = server(t);
  t.mock.method(console, 'error', () => {});
  const monthUrl = 'https://api.chess.com/pub/player/example/games/2022/12';
  const empty = () => Response.json({ games: [] });
  const blank = () => new Response('');

  for (const [label, json, pgn] of [
    ['listed 404', () => new Response(null, { status: 404 }), blank],
    ['failed JSON', () => new Response(null, { status: 503 }), blank],
    [
      'partial JSON',
      () => Response.json({ games: [] }, { status: 206 }),
      blank
    ],
    ['invalid JSON archive', () => Response.json({ games: [{}] }), blank],
    ['unavailable PGN', empty, () => new Response(null, { status: 503 })],
    ['missing PGN body', empty, () => new Response(null, { status: 204 })],
    ['whitespace PGN', empty, () => new Response('  ')],
    ['malformed PGN', empty, () => new Response('invalid')],
    ['unverified opponent', empty, () => new Response(opponentPgn(1))]
  ]) {
    const fetch = t.mock.method(globalThis, 'fetch', async url => {
      if (url.endsWith('/archives'))
        return Response.json({ archives: [monthUrl] });

      if (url === monthUrl) return json();

      if (url === monthUrl + '/pgn') return pgn();

      return empty();
    });
    const res = await request('performance', {
      before: '2023-12',
      recover: '1'
    });
    fetch.mock.restore();
    assert.equal(res.statusCode, 502, label);
    assert.equal(res.headers['Cache-Control'], 'no-store', label);
    assert.equal(firebase.cachePerformance.mock.callCount(), 0, label);
  }
});

test('a short lookup can stop waiting without cancelling shared archive recovery', async () => {
  const controller = new AbortController();
  const { cachedMonth } = loadTs('src/server/cache/archives.ts', {
    '@/server/requestLimits': { lookupDeadline: () => controller.signal }
  });
  const gate = Promise.withResolvers();
  const owner = cachedMonth('example', month, () => gate.promise);
  const joined = cachedMonth('example', month, () =>
    assert.fail('duplicate lookup')
  );
  controller.abort(new DOMException('Timed out', 'TimeoutError'));
  await assert.rejects(joined, { name: 'TimeoutError' });
  gate.resolve([game]);
  assert.equal((await owner).games.length, 1);
  const hit = await cachedMonth('example', month, () =>
    assert.fail('lost verified result')
  );
  assert.equal(hit.games.length, 1);
});
