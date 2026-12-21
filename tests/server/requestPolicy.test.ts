// @vitest-environment node
import { expect, test, vi } from 'vitest';
import * as cache from '@/server/cache/performance';
import { getPlayer } from '@/server/cache/profiles';
import type { HistoryResponse, OverviewPerformance } from '@/types/api';
import type { ChessComGame } from '@/types/chessCom';
import type { RatingHistory, RecentPerformance } from '@/types/domain';
import { mockFetch, requestApi, type Query } from '../helpers/server';

vi.mock('@/server/cache/profiles', () => ({
  getPlayer: vi.fn(async () => null),
  cachePlayer: vi.fn(async () => {})
}));
vi.mock('@/server/cache/performance', () => ({
  getCachedPerformance: vi.fn(async () => null),
  getCachedRatingPages: vi.fn(async () => []),
  cachePerformance: vi.fn(async () => {})
}));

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

function opponentPgn(length: number) {
  return Array.from(
    { length },
    (_, i) =>
      `[Event "Live Chess"]\n[White "Example"]\n[Black "op${i}"]\n[Link "https://www.chess.com/game/live/${i}"]`
  ).join('\n');
}

async function server() {
  vi.useFakeTimers({ toFake: ['Date'], now });
  const info = vi.spyOn(console, 'info').mockImplementation(() => {});
  // Next can bundle each route separately. Keep only the process globals warm.
  const { default: profile } = await import('@/pages/api/profile');
  vi.resetModules();
  const { default: performance } = await import('@/pages/api/performance');
  vi.resetModules();
  const { default: history } = await import('@/pages/api/history');
  const routes = { profile, performance, history };

  function request<T = unknown>(
    name: keyof typeof routes,
    query: Query = {},
    remoteAddress?: string,
    headers?: Record<string, string>
  ) {
    return requestApi<T>(
      routes[name],
      { username: 'Example', ...query },
      { remoteAddress, headers }
    );
  }

  return { request, info };
}

test('Overview skips saved history reads and writes on cold and warm visits with only recent games', async () => {
  const { request } = await server();
  const chess = mockFetch(async url =>
    url.endsWith('/archives')
      ? Response.json({ archives: [url.replace('archives', '2026/01')] })
      : Response.json({ games: [game] })
  );
  const cold = await request<OverviewPerformance>('performance', {
    saved: '1'
  });
  expect(cold.statusCode).toBe(200);
  expect(cold.body.saved).toStrictEqual([]);
  expect(cold.body.hasOlderArchives).toBe(false);
  expect(cold.body.winStreaks.chess_blitz.current).toBe(1);
  const summary = vi.mocked(cache.cachePerformance).mock.calls[0][1];
  vi.mocked(cache.getCachedPerformance).mockResolvedValue(summary);
  const warm = await request('performance', { saved: '1' });
  expect(warm.body).toStrictEqual(cold.body);
  expect(warm.headers['Cache-Control']).toMatch(/private, max-age=3600/);
  expect(chess).toHaveBeenCalledTimes(2);
  expect(cache.getCachedRatingPages).not.toHaveBeenCalled();
  expect(cache.cachePerformance).toHaveBeenCalledTimes(1);
});

test.each([
  { scenario: 'older game', available: true },
  { scenario: 'missing index', available: false }
])(
  '$scenario starts one saved read before monthly downloads',
  async ({ available }) => {
    const { request } = await server();
    const calls: string[] = [];

    vi.mocked(cache.getCachedRatingPages).mockImplementation(async () => {
      calls.push('saved');

      return [
        {
          before: '2025-01',
          ratings: { chess_rapid: [], chess_blitz: [], chess_bullet: [] }
        }
      ];
    });

    mockFetch(async url => {
      if (url.endsWith('/archives')) {
        calls.push('index');

        return Response.json(
          available ? { archives: [url.replace('archives', '2024/12')] } : {}
        );
      }

      calls.push('month');

      return Response.json({ games: [] });
    });
    const cold = await request<OverviewPerformance>('performance', {
      saved: '1'
    });
    expect(cold.statusCode).toBe(200);
    expect(cold.body.hasOlderArchives).toBe(available ? true : undefined);
    expect(cold.body.saved[0].before).toBe('2025-01');
    expect(calls.slice(0, 3)).toStrictEqual(['index', 'saved', 'month']);
    expect(calls.filter(call => call === 'saved').length).toBe(1);
  }
);

test('streaks, performance and History share a cold year, including compact PGN details', async () => {
  const { request } = await server();
  const months: string[] = [];
  mockFetch(async url => {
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
  expect(profile.body).not.toHaveProperty('winStreaks');
  expect(months).toHaveLength(0);
  const cold = await request<RecentPerformance>('performance');
  expect(cold.body.winStreaks.chess_blitz.current).toBe(1);
  expect(cold.body.periods['7'].chess_blitz?.record.win).toBe(1);
  expect(months).toHaveLength(13);
  expect(new Set(months).size).toBe(13);
  vi.advanceTimersByTime(299000);
  const history = await request<HistoryResponse>('history', {
    month,
    username: ' EXAMPLE '
  });
  expect(history.headers['Cache-Control']).toBe('private, max-age=1');
  expect(history.body.games[0].opening).toBe('Test Opening');
  expect(history.body.games[0].moves).toBe(2);
  expect(history.body.games[0]).not.toHaveProperty('pgn');
  const warm = await request<RecentPerformance>('performance');
  expect(warm.body.ratings).toStrictEqual(cold.body.ratings);
  expect(months).toHaveLength(13);
  vi.advanceTimersByTime(1000);
  await request('performance');
  expect(months.slice(13)).toStrictEqual(['2026/01']);
});

test('the same client is limited across routes before Firestore and recovers next minute', async () => {
  const { request } = await server();
  vi.stubEnv('VERCEL', '0');
  const fetch = mockFetch(async () => Response.json({ games: [] }));

  for (let i = 0; i < 60; i++) {
    const res = await request('history', { month }, undefined, {
      'x-forwarded-for': '192.0.2.' + i,
      'x-vercel-forwarded-for': '192.0.2.' + i
    });
    expect(res.statusCode).toBe(200);
  }

  vi.advanceTimersByTime(15000);

  for (const name of ['performance', 'profile', 'history'] as const) {
    const res = await request(name, { month });
    expect(res.statusCode).toBe(429);
    expect(res.body).toHaveProperty('code', 'RATE_LIMITED');
    expect(res.headers['Retry-After']).toBe(45);
    expect(res.headers['Cache-Control']).toBe('no-store');
  }

  expect(getPlayer).not.toHaveBeenCalled();
  expect(cache.getCachedPerformance).not.toHaveBeenCalled();
  expect((await request('history', { month }, '192.0.2.2')).statusCode).toBe(
    200
  );
  vi.advanceTimersByTime(45000);
  expect((await request('history', { month })).statusCode).toBe(200);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('an upstream cooldown stops retries and PGN recovery, then permits a fresh lookup', async () => {
  const { request } = await server();
  const fetch = mockFetch(async () => Response.json({ games: [] }));
  fetch.mockImplementationOnce(
    async () =>
      new Response(null, { status: 429, headers: { 'Retry-After': '120' } })
  );
  const failed = await request('history', { month });
  expect(failed.statusCode).toBe(429);
  expect(failed.headers['Retry-After']).toBe(120);
  expect(failed.headers['Cache-Control']).toBe('no-store');
  expect(fetch).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(120000);
  expect((await request('history', { month })).statusCode).toBe(200);
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('cold years consume the shared attempt budget and log counts without identifying players', async () => {
  const { request, info } = await server();
  const fetch = mockFetch(async () => Response.json({ games: [] }));

  for (let i = 0; i < 25; i++) {
    const res = await request('performance', { username: 'player' + i });
    expect(res.statusCode).toBe(200);
  }

  expect(info.mock.calls[0][1]).toStrictEqual({
    route: 'performance',
    attempts: 14,
    durationMs: 0,
    status: 200
  });
  expect((await request('performance')).statusCode).toBe(429);
  expect(fetch).toHaveBeenCalledTimes(360);
  expect(cache.cachePerformance).toHaveBeenCalledTimes(25);
  expect((await request('history', { month })).statusCode).toBe(429);
  expect(fetch).toHaveBeenCalledTimes(360);
});

test('a full 50-opponent recovery fits but repeated recovery is capped per lookup', async () => {
  const { request } = await server();
  const pgn = opponentPgn(50);
  const fetch = mockFetch(async url => {
    if (url.endsWith('/pgn')) return new Response(pgn);

    if (url.includes('/example/')) return new Response(null, { status: 503 });

    const [, id, year, number] = url.match(/op(\d+)\/games\/(\d+)\/(\d+)/)!;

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
  expect(res.statusCode).toBe(429);
  expect(fetch).toHaveBeenCalledTimes(80);
  expect(cache.cachePerformance).not.toHaveBeenCalled();
  const recovered = await request<HistoryResponse>('history', { month });
  expect(recovered.body.games).toHaveLength(50);
  expect(fetch).toHaveBeenCalledTimes(80);
});

test('profile and stats hold the two slots through body reads while shared archive requests queue', async () => {
  const { request } = await server();
  const gate = Promise.withResolvers<void>();
  const calls: string[] = [];
  mockFetch(async url => {
    calls.push(url);

    if (url.includes('/games/')) return Response.json({ games: [] });

    const response = Response.json(
      url.endsWith('/stats') ? {} : { username: 'Example', url }
    );
    const read = response.json.bind(response);

    response.json = async () => {
      await gate.promise;

      return read();
    };

    return response;
  });
  const profile = request('profile');
  await new Promise(resolve => setImmediate(resolve));
  const history = request('history', { month });
  const performance = request('performance');
  await new Promise(resolve => setImmediate(resolve));
  expect(calls).toHaveLength(2);
  gate.resolve();

  for (const res of await Promise.all([profile, history, performance]))
    expect(res.statusCode).toBe(200);

  expect(calls).toHaveLength(16);
  expect(new Set(calls).size).toBe(16);
});

test('overflow is rejected and a cancelled waiter frees its place in the queue', async () => {
  const { requestChess } = await import('@/server/chesscom/client');
  const gate = Promise.withResolvers<void>();
  const fetch = mockFetch(async () => {
    await gate.promise;

    return Response.json({});
  });
  const load = (signal?: AbortSignal) =>
    requestChess('archive', response => response.json(), signal);
  const running = [load(), load()];
  const controller = new AbortController();
  const waiting = load(controller.signal);
  const others = Array.from({ length: 31 }, () => load());
  await expect(load()).rejects.toMatchObject({ code: 'RATE_LIMITED' });
  controller.abort(new DOMException('Timeout', 'TimeoutError'));
  await expect(waiting).rejects.toMatchObject({ name: 'TimeoutError' });
  const replacement = load();
  expect(fetch).toHaveBeenCalledTimes(2);
  gate.resolve();
  await Promise.all([...running, ...others, replacement]);
  expect(fetch).toHaveBeenCalledTimes(34);
});

test('oversized months are served without evicting existing cached data', async () => {
  const { cachedMonth } = await import('@/server/cache/archives');
  const small = vi.fn(async () => [game]);
  const large = vi.fn(async () => [
    { ...game, opening: 'x'.repeat(12 * 1024 * 1024) }
  ]);
  await cachedMonth('small', month, small);

  for (let i = 0; i < 2; i++) {
    const result = await cachedMonth('large', month, large);
    expect(result?.games).toHaveLength(1);
  }

  await cachedMonth('small', month, small);
  expect(small).toHaveBeenCalledTimes(1);
  expect(large).toHaveBeenCalledTimes(2);
});

test('a 51-opponent PGN fails before verification and leaves no cached month', async () => {
  const { request } = await server();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const pgn = opponentPgn(51);
  const fetch = mockFetch(async () => Response.json({ games: [] }));
  fetch.mockImplementationOnce(async () => new Response(null, { status: 503 }));
  fetch.mockImplementationOnce(async () => new Response(pgn));
  expect((await request('history', { month })).statusCode).toBe(502);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect((await request('history', { month })).statusCode).toBe(200);
  expect(fetch).toHaveBeenCalledTimes(3);
});

test('a transient monthly error gets a fresh JSON read before any expensive recovery', async () => {
  const { request } = await server();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const prefix = 'https://api.chess.com/pub/player/example/games/';
  const calls: string[] = [];
  let first = true;
  mockFetch(async url => {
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
  expect(failed.statusCode).toBe(502);
  expect(failed.headers['Cache-Control']).toBe('no-store');
  expect(cache.cachePerformance).not.toHaveBeenCalled();
  expect(calls).toStrictEqual(['archives', '2026/01', '2025/12']);
  const complete = await request<RecentPerformance>('performance', {
    recover: '1'
  });
  expect(complete.statusCode).toBe(200);
  expect(complete.body.winStreaks.chess_blitz.current).toBe(2);
  expect(complete.body.periods['365'].chess_blitz?.record.win).toBe(2);
  expect(cache.cachePerformance).toHaveBeenCalledTimes(1);
  expect(calls.slice(3)).toStrictEqual(['archives', '2025/12']);
});

test('an index entry invalidates an empty month, and an unverified month never becomes a zero', async () => {
  const { request } = await server();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const url = 'https://api.chess.com/pub/player/example/games/2026/01';
  let games: ChessComGame[] = [];
  mockFetch(async path => {
    if (path.endsWith('/archives')) return Response.json({ archives: [url] });

    if (path.endsWith('/pgn')) return new Response('');

    return Response.json({ games });
  });
  expect(
    (await request<HistoryResponse>('history', { month })).body.games
  ).toStrictEqual([]);

  for (const query of [{}, { recover: '1' }]) {
    const res = await request('performance', query);
    expect(res.statusCode).toBe(502);
    expect(cache.cachePerformance).not.toHaveBeenCalled();
  }

  games = [game];
  const res = await request<RecentPerformance>('performance');
  expect(res.body.winStreaks.chess_blitz.current).toBe(1);
  expect(cache.cachePerformance).toHaveBeenCalledTimes(1);
});

test('historical ratings survive a listed empty month only after an empty PGN confirms it', async () => {
  const { request } = await server();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const prefix = 'https://api.chess.com/pub/player/example/games/';
  const before = '2023-12';
  const january = {
    ...game,
    time_class: 'rapid',
    end_time: Date.UTC(2023, 0, 5) / 1000
  };
  const december = { ...january, end_time: Date.UTC(2022, 11, 5) / 1000 };
  let games: ChessComGame[] = [];
  const calls: string[] = [];
  mockFetch(async url => {
    const path = url.slice(prefix.length);
    calls.push(path);

    if (path === 'archives')
      return Response.json({
        archives: [prefix + '2022/12', prefix + '2023/01']
      });

    if (path === '2023/01') return Response.json({ games: [january] });

    if (path === '2022/12/pgn') return new Response('');

    expect(path).toBe('2022/12');

    return Response.json({ games });
  });

  const first = await request('performance', { before });
  expect(first.statusCode).toBe(502);
  expect(calls).toStrictEqual(['archives', '2023/01', '2022/12']);

  const retry = await request<RatingHistory>('performance', {
    before,
    recover: '1'
  });
  expect(retry.statusCode).toBe(200);
  expect(calls.slice(3)).toStrictEqual(['archives', '2022/12', '2022/12/pgn']);
  expect(retry.body.chess_rapid).toStrictEqual([
    { time: january.end_time, rating: 1500 }
  ]);
  expect(retry.headers['Cache-Control']).toBe('no-store');
  expect(cache.cachePerformance).not.toHaveBeenCalled();

  games = [december];
  const corrected = await request<RatingHistory>('performance', { before });
  expect(corrected.body.chess_rapid.map(point => point.time)).toStrictEqual([
    december.end_time,
    january.end_time
  ]);
  expect(corrected.headers['Cache-Control']).toMatch(/immutable/);
  expect(cache.cachePerformance).toHaveBeenCalledTimes(1);
});

test('historical recovery still rejects missing, invalid or unverified games', async () => {
  const { request } = await server();
  vi.spyOn(console, 'error').mockImplementation(() => {});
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
  ] as const) {
    mockFetch(async url => {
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
    expect(res.statusCode, label).toBe(502);
    expect(res.headers['Cache-Control'], label).toBe('no-store');
    expect(cache.cachePerformance, label).not.toHaveBeenCalled();
  }
});

test('a short lookup can stop waiting without cancelling shared archive recovery', async () => {
  const controller = new AbortController();
  const limits = await import('@/server/requestLimits');
  vi.spyOn(limits, 'lookupDeadline').mockReturnValue(controller.signal);
  const { cachedMonth } = await import('@/server/cache/archives');
  const gate = Promise.withResolvers<ChessComGame[]>();
  const owner = cachedMonth('example', month, () => gate.promise);
  const joined = cachedMonth('example', month, () =>
    expect.fail('duplicate lookup')
  );
  controller.abort(new DOMException('Timed out', 'TimeoutError'));
  await expect(joined).rejects.toMatchObject({ name: 'TimeoutError' });
  gate.resolve([game]);
  expect((await owner)?.games).toHaveLength(1);
  const hit = await cachedMonth('example', month, () =>
    expect.fail('lost verified result')
  );
  expect(hit?.games).toHaveLength(1);
});
