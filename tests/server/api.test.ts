// @vitest-environment node
import type { NextApiHandler } from 'next';
import { beforeEach, expect, test, vi } from 'vitest';
import calculate from '@/domain/performance';
import { ARCHIVE_VERSION } from '@/lib/api/archivePolicy';
import {
  validPerformance,
  validHistoricalPerformance
} from '@/lib/api/performanceData';
import {
  fetchArchive,
  fetchProfile,
  profileErrorMessage
} from '@/lib/api/playerRequests';
import type { ApiError } from '@/server/api';
import upstream from '@/server/chesscom/fetchWithRetry';
import type { ProfileResponse } from '@/types/api';
import type { CachedPlayerProfile } from '@/types/firestore';
import { mockFetch, requestApi, type Query } from '../helpers/server';

const { cert, getApps, getFirestore } = vi.hoisted(() => ({
  cert: vi.fn(),
  getApps: vi.fn(() => [{}]),
  getFirestore: vi.fn()
}));
vi.mock('firebase-admin/app', () => ({
  getApps,
  cert,
  initializeApp: vi.fn()
}));
vi.mock('firebase-admin/firestore', () => ({ getFirestore }));
vi.mock('@/server/chesscom/fetchWithRetry', () => ({ default: vi.fn() }));

const profile = {
  username: 'Example',
  url: 'https://www.chess.com/member/example'
};

let profiles: typeof import('@/server/cache/profiles');
let cache: typeof import('@/server/cache/performance');
let routes: Record<'profile' | 'history' | 'performance', NextApiHandler>;

beforeEach(async () => {
  profiles = await import('@/server/cache/profiles');
  cache = await import('@/server/cache/performance');
  routes = {
    profile: (await import('@/pages/api/profile')).default,
    history: (await import('@/pages/api/history')).default,
    performance: (await import('@/pages/api/performance')).default
  };
  vi.mocked(upstream).mockImplementation(async url =>
    Response.json(url.endsWith('/stats') ? {} : profile)
  );
});

function expectError(
  res: Awaited<ReturnType<typeof requestApi<ApiError>>>,
  status: number,
  code: ApiError['code']
) {
  expect(res.statusCode).toBe(status);
  expect(res.headers['Cache-Control']).toBe('no-store');
  expect(Object.keys(res.body).sort()).toStrictEqual(['code', 'message']);
  expect(res.body.code).toBe(code);
  expect(typeof res.body.message).toBe('string');
  expect(res.body.message.length).toBeTruthy();
}

test('every route rejects invalid methods and usernames before loading any data', async () => {
  const getPlayer = vi.spyOn(profiles, 'getPlayer').mockResolvedValue(null);
  const getPerformance = vi
    .spyOn(cache, 'getCachedPerformance')
    .mockResolvedValue(null);
  const history = await import('@/server/services/history');
  const performance = await import('@/server/chesscom/performance');
  const archive = vi.spyOn(history, 'fetchGameArchive').mockResolvedValue(null);
  const summary = vi.spyOn(performance, 'default');

  for (const [name, handler] of Object.entries(routes)) {
    const request = (query: Query, method = 'GET') =>
      requestApi<ApiError>(handler, query, { method });
    const post = await request({ username: 'Example' }, 'POST');
    expectError(post, 405, 'METHOD_NOT_ALLOWED');
    expect(post.headers.Allow).toBe('GET');

    for (const username of [
      undefined,
      '',
      '  ',
      ['test'],
      '../path',
      'a?b',
      'x'.repeat(101)
    ]) {
      expectError(
        await request({ username, month: '2025-01' }),
        400,
        'INVALID_USERNAME'
      );
    }

    if (name === 'performance') {
      for (const filters of [
        { since: '2099-12' },
        { before: '2020-01', since: '2019-01' }
      ])
        expectError(
          await request({ username: 'test', ...filters }),
          400,
          'INVALID_MONTH'
        );
    }
  }

  for (const load of [getPlayer, getPerformance, archive, summary, upstream])
    expect(load).not.toHaveBeenCalled();
});

test.each(['read', 'write'])(
  'profile cache %s outages still serve fresh data and normalized cache keys',
  async failure => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const getPlayer = vi.spyOn(profiles, 'getPlayer').mockResolvedValue(null);
    const cachePlayer = vi
      .spyOn(profiles, 'cachePlayer')
      .mockResolvedValue(undefined);

    if (failure === 'read') getPlayer.mockRejectedValue(new Error('offline'));
    else cachePlayer.mockRejectedValue(new Error('offline'));

    const res = await requestApi<ProfileResponse>(routes.profile, {
      username: ' EXAMPLE '
    });
    expect(res.statusCode).toBe(200);
    expect(getPlayer).toHaveBeenCalledWith('example');
    expect(cachePlayer).toHaveBeenCalledWith(
      expect.objectContaining({ username: 'example' })
    );
    expect(res.body.profile).toStrictEqual(profile);
    expect(res.body).not.toHaveProperty('winStreaks');
  }
);

test('invalid or stale profile documents are replaced, valid documents are reused', async () => {
  const now = Date.UTC(2026, 0, 1);
  vi.useFakeTimers({ toFake: ['Date'], now });
  let saved!: CachedPlayerProfile;
  vi.spyOn(profiles, 'getPlayer').mockImplementation(async () => saved);
  const cachePlayer = vi
    .spyOn(profiles, 'cachePlayer')
    .mockImplementation(async document => {
      saved = document;
    });
  const request = () => requestApi(routes.profile);
  const first = await request();
  expect((await request()).body).toStrictEqual(first.body);
  expect(cachePlayer).toHaveBeenCalledTimes(1);
  saved.timestamp = saved.data.timestamp = now / 1000 + 60;
  await request();
  Object.assign(saved.data.stats, { chess_blitz: { last: {} } });
  await request();
  Object.assign(saved.data.stats, { calculatedStats: {} });
  await request();
  vi.advanceTimersByTime(3600000);
  await request();
  expect(cachePlayer).toHaveBeenCalledTimes(5);
});

test('profile failures use public error codes and never write the cache', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(profiles, 'getPlayer').mockResolvedValue(null);
  const cachePlayer = vi
    .spyOn(profiles, 'cachePlayer')
    .mockResolvedValue(undefined);
  vi.spyOn(console, 'info').mockImplementation(() => {});

  for (const [reply, status, code] of [
    [() => new Response(null, { status: 404 }), 404, 'PLAYER_NOT_FOUND'],
    [() => new Response(null, { status: 429 }), 429, 'RATE_LIMITED'],
    [() => new Response(null, { status: 503 }), 502, 'UPSTREAM_ERROR'],
    [() => new Response(null, { status: 504 }), 504, 'UPSTREAM_TIMEOUT'],
    [
      () => {
        throw new DOMException('private details', 'TimeoutError');
      },
      504,
      'UPSTREAM_TIMEOUT'
    ],
    [
      () => {
        throw new Error('private details');
      },
      502,
      'UPSTREAM_ERROR'
    ],
    [() => Response.json({}), 502, 'UPSTREAM_ERROR'],
    [() => new Response('{'), 502, 'UPSTREAM_ERROR'],
    [
      (url: string) =>
        Response.json(url.endsWith('/stats') ? { chess_rapid: {} } : profile),
      502,
      'UPSTREAM_ERROR'
    ]
  ] as const) {
    vi.mocked(upstream).mockImplementation(async url => reply(url));
    const res = await requestApi<ApiError>(routes.profile);
    expectError(res, status, code);
    expect(res.body.message).not.toMatch(/private details/);
  }

  expect(cachePlayer).not.toHaveBeenCalled();
});

test('archive rate limits, missing players and recovery timeouts retain their status', async () => {
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(cache, 'getCachedPerformance').mockResolvedValue(null);
  const cachePerformance = vi
    .spyOn(cache, 'cachePerformance')
    .mockResolvedValue(undefined);

  for (const name of ['history', 'performance'] as const) {
    for (const [reply, status, code] of [
      [() => new Response(null, { status: 429 }), 429, 'RATE_LIMITED'],
      [() => new Response(null, { status: 404 }), 404, 'PLAYER_NOT_FOUND'],
      [
        () => {
          throw new DOMException('timeout', 'TimeoutError');
        },
        504,
        'UPSTREAM_TIMEOUT'
      ]
    ] as const) {
      vi.mocked(upstream).mockImplementation(async () => reply());
      expectError(
        await requestApi<ApiError>(routes[name], {
          username: 'test',
          month: '2025-01'
        }),
        status,
        code
      );
    }
  }

  expect(cachePerformance).not.toHaveBeenCalled();
});

test('API clients show safe error messages for profile and history requests', async () => {
  const message = 'Please try again later.';
  mockFetch(async () =>
    Response.json({ code: 'RATE_LIMITED', message }, { status: 429 })
  );
  await expect(
    fetchProfile('example').catch(profileErrorMessage)
  ).resolves.toBe(message);
  expect(
    await fetchArchive('archive', new AbortController().signal)
  ).toStrictEqual({ error: message });
  expect(profileErrorMessage(new Error('private details'))).not.toMatch(
    /private details/
  );
});

test('Firebase initialization failures do not prevent profile lookups', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  getApps.mockReturnValue([]);
  cert.mockImplementation(() => {
    throw new Error('Missing credentials');
  });
  expect(cert).not.toHaveBeenCalled();
  expectError(
    await requestApi<ApiError>(routes.profile, { username: '?bad' }),
    400,
    'INVALID_USERNAME'
  );
  expect(cert).not.toHaveBeenCalled();
  const res = await requestApi<ProfileResponse>(routes.profile);
  expect(res.statusCode).toBe(200);
  expect(res.body.profile).toStrictEqual(profile);
  expect(cert).toHaveBeenCalled();
});

test('performance cache preserves Firestore paths, versions and saved rating pages', async () => {
  const summary = calculate([], 'example', Date.now() / 1000);
  const { ratings } = summary;
  const documents = new Map<string, Record<string, unknown>>();
  const db = (path: string) => ({
    collection: (name: string) => db(path + '/' + name),
    doc: (name: string) => db(path + '/' + name),
    set: async (value: Record<string, unknown>) => documents.set(path, value),
    get: async () => ({
      get: (key: string) => documents.get(path)?.[key],
      data: () => documents.get(path)
    }),
    where: (key: string, operator: string, value: string) => {
      expect(path).toBe('/performance/example/history');
      expect([key, operator, value]).toStrictEqual([
        'archiveVersion',
        '==',
        ARCHIVE_VERSION
      ]);

      return {
        select: (field: string) => {
          expect(field).toBe('ratings');

          return {
            get: async () => ({
              docs: [
                { id: '2024-01', get: () => ratings },
                { id: '2023-01', get: () => null }
              ]
            })
          };
        }
      };
    }
  });
  getFirestore.mockReturnValue(db(''));

  for (const before of [undefined, '2024-01']) {
    const path = '/performance/example' + (before ? '/history/' + before : '');
    documents.set(path, { archiveVersion: 'old' });
    expect(await cache.getCachedPerformance('example', before)).toBe(null);
    await cache.cachePerformance('example', summary, before);
    const stored = { ...summary, archiveVersion: ARCHIVE_VERSION };
    expect(documents.get(path)).toStrictEqual(stored);
    expect(await cache.getCachedPerformance('example', before)).toStrictEqual(
      stored
    );
  }

  expect(await cache.getCachedRatingPages('example')).toStrictEqual([
    { before: '2024-01', ratings }
  ]);
});

test('performance replaces invalid records and rating points, including historical pages', async () => {
  const fresh = calculate([], 'example', Date.now() / 1000);
  const cachePerformance = vi
    .spyOn(cache, 'cachePerformance')
    .mockResolvedValue(undefined);
  const broken = structuredClone(fresh);
  broken.periods['30'].chess_rapid!.record.win = -1;
  const read = vi
    .spyOn(cache, 'getCachedPerformance')
    .mockResolvedValue(broken);
  const performance = await import('@/server/chesscom/performance');
  vi.spyOn(performance, 'default').mockResolvedValue(fresh);
  expect((await requestApi(routes.performance)).body).toStrictEqual(fresh);
  read.mockResolvedValue({
    ...fresh,
    ratings: { ...fresh.ratings, chess_blitz: [{ rating: 'invalid' }] }
  });
  const page = await requestApi(routes.performance, {
    username: 'example',
    before: '2020-01'
  });
  expect(page.body).toStrictEqual(fresh.ratings);
  expect(cachePerformance).toHaveBeenCalledTimes(2);
});

test('a stalled Firestore read and write cannot hold the profile open', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const stalled = () => new Promise(() => {});
  const db = {
    collection: () => db,
    doc: () => db,
    get: vi.fn(stalled),
    set: vi.fn(stalled)
  };
  getFirestore.mockReturnValue(db);
  const result = requestApi<ProfileResponse>(routes.profile);
  expect(db.get).toHaveBeenCalledOnce();
  expect(db.set).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1500);
  expect(db.set).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1500);
  expect((await result).body.profile).toStrictEqual(profile);
});

test('old rating pages remain usable while recent summaries require validated streaks', () => {
  const summary = calculate([], 'example', Date.now() / 1000);
  expect(validPerformance(summary)).toBe(true);
  summary.winStreaks.chess_rapid.current = -1;
  expect(validPerformance(summary)).toBe(false);
  const legacy = {
    periods: summary.periods,
    ratings: summary.ratings,
    timestamp: summary.timestamp
  };
  expect(validPerformance(legacy)).toBe(false);
  expect(validHistoricalPerformance(legacy)).toBe(true);
});
