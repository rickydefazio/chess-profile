// @vitest-environment node
import { assert, beforeEach, expect, test, vi } from 'vitest';
import calculateRecentPerformance, {
  createPerformanceSummary
} from '@/domain/performance';
import { calculatePerformance } from '@/domain/statistics';
import resolveRatingPages, { archiveRecentYear } from '@/domain/ratingPages';
import { ratingTimeline, DAY } from '@/domain/ratings';
import {
  cachePerformance,
  getCachedPerformance,
  getCachedRatingPages
} from '@/server/cache/performance';
import { getPlayer, cachePlayer } from '@/server/cache/profiles';
import upstream from '@/server/chesscom/fetchWithRetry';
import { compactGame } from '@/server/chesscom/gameDetails';
import { archiveGames } from '@/server/services/history';
import type { OverviewPerformance, ProfileResponse } from '@/types/api';
import type { ChessComGame } from '@/types/chessCom';
import type {
  PlayerPerformance,
  RatingHistory,
  RatingPage,
  RecentPerformance,
  TimePeriod
} from '@/types/domain';
import type { CachedPlayerProfile } from '@/types/firestore';
import { requestApi, resetServer, type Query } from '../helpers/server';

vi.mock('@/server/cache/performance', () => ({
  getCachedPerformance: vi.fn(async () => null),
  getCachedRatingPages: vi.fn(async () => []),
  cachePerformance: vi.fn(async () => {})
}));
vi.mock('@/server/cache/profiles', () => ({
  getPlayer: vi.fn(),
  cachePlayer: vi.fn()
}));
vi.mock('@/server/chesscom/fetchWithRetry', () => ({ default: vi.fn() }));

const calculateRecent = (
  games: ChessComGame[],
  username: string,
  timestamp: number
) => calculateRecentPerformance(games.map(compactGame), username, timestamp);

const asOf = Date.UTC(2026, 0, 5, 12) / 1000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: asOf * 1000 });
});

async function performanceApi() {
  const source = await import('@/server/chesscom/performance');
  const fetchPerformance = vi.spyOn(source, 'default');
  const { default: handler } = await import('@/pages/api/performance');
  const request = <T = unknown>(query: Query = {}, method = 'GET') =>
    requestApi<T>(handler, { username: 'Example', ...query }, { method });

  return { request, fetchPerformance };
}

const game = (
  daysAgo: number,
  result = 'win',
  options: Partial<ChessComGame> = {}
) => ({
  white: { username: 'Example', result },
  black: {
    username: 'Opponent',
    result: result === 'win' ? 'resigned' : 'win'
  },
  end_time: asOf - daysAgo * 86400,
  time_class: 'rapid',
  rules: 'chess',
  rated: true,
  ...options
});

test('rolling windows include their exact cutoff and exclude older/future games', () => {
  const games = [
    game(7),
    game(30),
    game(90),
    game(90 + 1 / 86400),
    game(365),
    game(365 + 1 / 86400),
    game(-1)
  ];
  const { periods } = calculateRecent(games, 'EXAMPLE', asOf);
  expect(calculatePerformance(periods['7']).totalGames).toBe(1);
  expect(calculatePerformance(periods['30']).totalGames).toBe(2);
  expect(calculatePerformance(periods['90']).totalGames).toBe(3);
  expect(calculatePerformance(periods['365']).totalGames).toBe(5);
});

test('both player colors, mode totals, draws, and win percentage are counted correctly', () => {
  const games = [
    game(1),
    game(2, 'resigned', { time_class: 'blitz' }),
    game(3, 'agreed'),
    game(4, 'win', {
      time_class: 'bullet',
      white: { username: 'Opponent', result: 'win' },
      black: { username: 'eXaMpLe', result: 'timeout' }
    })
  ];
  const { periods } = calculateRecent(games, 'example', asOf);
  expect(calculatePerformance(periods['7'])).toStrictEqual({
    wins: 1,
    losses: 2,
    draws: 1,
    totalGames: 4,
    winPercentage: 25
  });
  expect(periods['7'].chess_rapid?.record.draw).toBe(1);
  expect(periods['7'].chess_blitz?.record.loss).toBe(1);
  expect(periods['7'].chess_bullet?.record.loss).toBe(1);
});

test('all documented standard-chess draw and loss results are classified', () => {
  const draws = [
    'agreed',
    'repetition',
    'stalemate',
    'insufficient',
    '50move',
    'timevsinsufficient'
  ];
  const losses = ['checkmated', 'timeout', 'resigned', 'lose', 'abandoned'];
  const { periods } = calculateRecent(
    [...draws, ...losses].map(result => game(1, result)),
    'example',
    asOf
  );
  expect(calculatePerformance(periods['7']).draws).toBe(6);
  expect(calculatePerformance(periods['7']).losses).toBe(5);
});

test('unrated games, variants, unsupported modes/results, and unrelated players are excluded', () => {
  const games = [
    game(1, 'win', { rated: false }),
    game(1, 'win', { rules: 'chess960' }),
    game(1, 'win', { time_class: 'daily' }),
    game(1, 'unknown'),
    game(1, 'win', { white: { username: 'SomeoneElse', result: 'win' } }),
    game(1, 'win', { end_time: NaN })
  ];
  const result = calculateRecent(games, 'example', asOf);

  for (const records of Object.values(result.periods)) {
    expect(calculatePerformance(records)).toStrictEqual({
      wins: 0,
      losses: 0,
      draws: 0,
      totalGames: 0,
      winPercentage: null
    });
  }
});

test('a sparse year reads one index and only active months, including both boundaries', async () => {
  const calls: string[] = [];
  const prefix = 'https://api.chess.com/pub/player/example/games/';
  const { default: getRecent } = await import('@/server/chesscom/performance');
  vi.mocked(upstream).mockImplementation(async url => {
    calls.push(url.slice(prefix.length));

    if (url.endsWith('/archives'))
      return Response.json({
        archives: ['2024/12', '2025/01', '2026/01'].map(key => prefix + key)
      });

    return Response.json({
      games: [game(url.endsWith('2026/01') ? 1 : 365)]
    });
  });
  const result = await getRecent('example');
  expect(calls).toStrictEqual(['archives', '2026/01', '2025/01']);
  expect(calculatePerformance(result.periods['90']).wins).toBe(1);
  expect(calculatePerformance(result.periods['365']).wins).toBe(2);
  expect(result.timestamp).toBe(asOf);
});

test('a lagging index cannot hide the first game of the current month', async () => {
  const calls: string[] = [];
  const { default: recent } = await import('@/server/chesscom/performance');
  vi.mocked(upstream).mockImplementation(async url => {
    calls.push(url.split('/games/')[1]);

    return Response.json(
      url.endsWith('/archives') ? { archives: [] } : { games: [game(1)] }
    );
  });
  const result = await recent('example');
  expect(calls).toStrictEqual(['archives', '2026/01']);
  expect(result.winStreaks.chess_rapid.current).toBe(1);
});

test('failed or malformed archives reject the entire summary', async () => {
  const { default: getRecent } = await import('@/server/chesscom/performance');

  for (const status of [429, 200]) {
    vi.mocked(upstream).mockImplementation(async () =>
      Response.json({}, { status })
    );
    await expect(getRecent('example')).rejects.toThrow();
  }
});

test('performance API uses a fresh cache and validates requests before fetching', async () => {
  const cached = calculateRecent([], 'example', asOf);
  const { request, fetchPerformance } = await performanceApi();
  vi.mocked(getCachedPerformance).mockResolvedValue(cached);
  const response = await request({ username: 'EXAMPLE' });
  expect(response.statusCode).toBe(200);
  expect(response.body).toStrictEqual(cached);

  for (const username of [undefined, ['example'], '', '../bad']) {
    expect((await request({ username })).statusCode).toBe(400);
  }

  const invalidMethod = await request({}, 'POST');
  expect(invalidMethod.statusCode).toBe(405);
  expect(invalidMethod.headers.Allow).toBe('GET');
  expect(fetchPerformance).not.toHaveBeenCalled();
});

test('performance API refreshes expired summaries and caches only successful results', async () => {
  const { request, fetchPerformance } = await performanceApi();
  const performance = calculateRecent([], 'example', asOf);
  vi.mocked(getCachedPerformance).mockResolvedValue({
    ...performance,
    timestamp: asOf - 3600
  });
  fetchPerformance.mockResolvedValue(performance);
  const response = await request({ username: 'EXAMPLE' });
  expect(response.statusCode).toBe(200);
  expect(cachePerformance).toHaveBeenCalledWith(
    'example',
    performance,
    undefined
  );
});

test('performance API refreshes fresh caches that lack the yearly period', async () => {
  const { request, fetchPerformance } = await performanceApi();
  const performance = calculateRecent([], 'example', asOf);
  const periods: Partial<RecentPerformance['periods']> = {
    ...performance.periods
  };
  delete periods['365'];
  vi.mocked(getCachedPerformance).mockResolvedValue({
    ...performance,
    periods
  });
  fetchPerformance.mockResolvedValue(performance);
  const response = await request();
  expect(response.statusCode).toBe(200);
  expect(response.body).toStrictEqual(performance);
  expect(cachePerformance).toHaveBeenCalledWith(
    'example',
    performance,
    undefined
  );
});

test('performance API returns 502 without caching a failed archive lookup', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { request, fetchPerformance } = await performanceApi();
  fetchPerformance.mockRejectedValue(new Error('Upstream unavailable'));
  const response = await request();
  expect(response.statusCode).toBe(502);
  expect(cachePerformance).not.toHaveBeenCalled();
});

test('cache outages do not prevent fresh performance from being returned', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { request, fetchPerformance } = await performanceApi();
  const performance = calculateRecent([], 'example', asOf);
  vi.mocked(getCachedPerformance).mockRejectedValue(
    new Error('Cache read unavailable')
  );
  vi.mocked(cachePerformance).mockRejectedValue(
    new Error('Cache write unavailable')
  );
  fetchPerformance.mockResolvedValue(performance);
  const response = await request();
  expect(response.statusCode).toBe(200);
  expect(response.body).toStrictEqual(performance);
});

test('unknown results break streaks without adding a record or a History row', () => {
  const games = [
    game(3),
    game(2, 'unknown'),
    game(1),
    game(0, 'resigned', { rated: false }),
    game(0, 'timeout', { rules: 'chess960' }),
    game(-1, 'timeout')
  ].map(compactGame);
  const { periods, winStreaks } = calculateRecentPerformance(
    games,
    'EXAMPLE',
    asOf
  );
  expect(periods['7'].chess_rapid?.record).toStrictEqual({
    win: 2,
    loss: 0,
    draw: 0
  });
  expect(winStreaks.chess_rapid).toStrictEqual({
    current: 1,
    since: asOf - 86400
  });
  const rows = archiveGames(games, 'EXAMPLE', '2026-01', asOf);
  expect(rows.map(row => row.timestamp)).toStrictEqual([
    asOf - 86400,
    asOf - 3 * 86400
  ]);
});

test('win streaks count each mode independently within the last 90 days', () => {
  const months = {
    '2026/01': [
      game(3, 'agreed', { time_class: 'bullet' }),
      game(1),
      game(1.5, 'win', { rated: false }),
      game(2, 'resigned', { rated: false }),
      game(1, 'win', { time_class: 'blitz', rated: false }),
      game(4, 'win', { time_class: 'bullet' }),
      game(2, 'resigned', { time_class: 'blitz' }),
      game(3, 'resigned', { rules: 'chess960' }),
      game(3, 'resigned', { time_class: 'daily' })
    ],
    '2025/12': undefined,
    '2025/11': [],
    '2025/10': [
      game(90, 'win', {
        white: { username: 'Opponent', result: 'resigned' },
        black: { username: 'eXaMpLe', result: 'win' }
      }),
      game(90 + 1 / 86400),
      game(71, 'win', { time_class: 'blitz' })
    ],
    '2025/09': [game(100)]
  };
  const summary = createPerformanceSummary('EXAMPLE', asOf);

  for (const games of Object.values(months))
    summary.add((games ?? []).map(compactGame));

  expect(summary.finish().winStreaks).toStrictEqual({
    chess_rapid: { current: 2, since: game(90).end_time },
    chess_blitz: { current: 0, since: null },
    chess_bullet: { current: 0, since: null }
  });
});

test('streaks use the entire 90-day window even across five calendar months', () => {
  const timestamp = Date.UTC(2025, 4, 1, 12) / 1000;
  const cutoff = Date.UTC(2025, 0, 31, 12) / 1000;
  const { winStreaks } = calculateRecent(
    [
      game(0, 'win', { end_time: cutoff }),
      game(0, 'win', { end_time: cutoff - 1 }),
      game(0, 'win', { end_time: timestamp + 1 })
    ],
    'example',
    timestamp
  );
  expect(winStreaks.chess_rapid).toStrictEqual({ current: 1, since: cutoff });
});

test('streaks stop independently at the latest non-win even in unsorted archives', () => {
  const { winStreaks } = calculateRecent(
    [
      game(5, 'win', { time_class: 'blitz' }),
      game(2, 'resigned', { time_class: 'blitz' }),
      game(3, 'agreed', { time_class: 'bullet' }),
      game(4, 'resigned'),
      game(1, 'win', { time_class: 'blitz' })
    ],
    'example',
    asOf
  );
  expect(winStreaks.chess_blitz).toStrictEqual({
    current: 1,
    since: game(1).end_time
  });
});

test('profile API refreshes a legacy cache and serves ratings without touching archives', async () => {
  const best = {
    rating: 1720,
    date: asOf,
    game: 'https://www.chess.com/game/live/123'
  };
  const stats = {
    chess_rapid: {
      last: { rating: 1584 },
      best,
      record: { win: 3, loss: 2, draw: 0 }
    }
  };
  const legacy = {
    timestamp: asOf,
    data: { winStreak: { current: 7, since: asOf } }
  };
  let cached: CachedPlayerProfile | typeof legacy = legacy;
  const calls: string[] = [];
  const { default: handler } = await import('@/pages/api/profile');
  vi.mocked(getPlayer).mockImplementation(async () => cached);
  vi.mocked(cachePlayer).mockImplementation(async document => {
    cached = document;
  });
  vi.mocked(upstream).mockImplementation(async url => {
    calls.push(url);

    return Response.json(
      url.endsWith('/stats') ? stats : { username: 'Example', url }
    );
  });

  for (let request = 0; request < 2; request++) {
    const response = await requestApi<ProfileResponse>(handler, {
      username: 'EXAMPLE'
    });
    expect(response.statusCode).toBe(200);
    expect(response.body).not.toHaveProperty('winStreaks');
    expect(response.body.stats.chess_rapid?.best).toStrictEqual(best);
    expect(cached.data).toStrictEqual(response.body);
  }

  const base = 'https://api.chess.com/pub/player/example';
  expect(calls).toStrictEqual([base, base + '/stats']);
});

test('rating series uses the selected player, mode and rolling window in time order', () => {
  const rated = (
    daysAgo: number,
    rating: number,
    options?: Partial<ChessComGame>
  ) =>
    game(daysAgo, 'win', {
      white: { username: 'Example', result: 'win', rating },
      ...options
    });
  const { ratings } = calculateRecent(
    [
      rated(1, 1215),
      rated(1.1, 1200),
      rated(7, 1190),
      rated(7.01, 1180),
      rated(30, 1170),
      rated(30.1, 1160),
      rated(366, 1000),
      rated(3, 999, { rated: false }),
      rated(4, 999, { rules: 'chess960' }),
      rated(5, NaN),
      rated(-1, 999),
      game(1),
      rated(2, 900, { time_class: 'blitz' }),
      game(3, 'win', {
        white: { username: 'Opponent', result: 'win', rating: 1800 },
        black: { username: 'EXAMPLE', result: 'resigned', rating: 1195 }
      })
    ],
    'example',
    asOf
  );
  const series = (period: TimePeriod) =>
    ratingTimeline(ratings.chess_rapid, period, asOf)
      .map(point => point.rating)
      .filter((rating, index, values) => rating !== values[index - 1]);
  expect(series('7')).toStrictEqual([1190, 1195, 1200, 1215]);
  expect(series('30')).toStrictEqual([1170, 1190, 1195, 1215]);
  expect(series('365')).toStrictEqual([1000, 1170, 1190, 1195, 1215]);
  expect(series('all')).toStrictEqual([1000, 1170, 1190, 1195, 1215]);
  expect(ratings.chess_blitz).toStrictEqual([
    { time: game(2).end_time, rating: 900 }
  ]);
  expect(ratings.chess_bullet).toStrictEqual([]);
});

test('historical pages cover twelve complete months before the cursor', async () => {
  const calls: string[] = [];
  const { default: getRecent } = await import('@/server/chesscom/performance');
  vi.mocked(upstream).mockImplementation(async url => {
    if (url.endsWith('/archives')) return new Response(null, { status: 503 });

    calls.push(url.slice(-7));

    return Response.json({ games: [] });
  });
  await getRecent('example', '2024-03');
  expect(calls).toHaveLength(12);
  expect(calls[0]).toBe('2024/02');
  expect(calls[11]).toBe('2023/03');
});

test('performance API refreshes pre-chart caches and separates historical pages', async () => {
  const summary = calculateRecent([], 'example', asOf);
  const cache = new Map<string | undefined, unknown>([
    [undefined, { periods: summary.periods, timestamp: asOf }]
  ]);
  const { request, fetchPerformance } = await performanceApi();
  vi.mocked(getCachedPerformance).mockImplementation(async (_, before) =>
    cache.get(before)
  );
  vi.mocked(cachePerformance).mockImplementation(async (_, data, before) => {
    cache.set(before, data);
  });
  fetchPerformance.mockResolvedValue(summary);

  expect((await request()).body).toStrictEqual(summary);
  expect((await request({ before: '2023-02' })).body).toStrictEqual(
    summary.ratings
  );
  expect((await request({ before: '2023-02' })).body).toStrictEqual(
    summary.ratings
  );

  for (const invalid of ['2023-13', '2099-01', '../bad', ['2022-01']]) {
    expect((await request({ before: invalid })).statusCode).toBe(400);
  }

  expect(fetchPerformance.mock.calls.map(([, before]) => before)).toStrictEqual(
    [undefined, '2023-02']
  );
});

test('inactive periods span the full window at the current mode rating', () => {
  for (const period of ['7', '30', '90', '365', 'all'] as const) {
    const joined = asOf - 500 * DAY;
    const start = period === 'all' ? joined : asOf - Number(period) * DAY;
    const points = ratingTimeline([], period, asOf, 1450, joined);
    expect(points[0].time).toBe(start);
    expect(points.at(-1)?.time).toBe(asOf);
    expect(points.every(point => point.rating === 1450)).toBeTruthy();
  }

  const previous = [{ time: asOf - 8 * DAY, rating: 1300 }];
  expect(
    ratingTimeline(previous, '7', asOf, 1450).every(
      point => point.rating === 1450
    )
  ).toBeTruthy();
  expect(ratingTimeline([], '7', asOf)).toStrictEqual([]);
});

test('the timeline holds ratings across gaps and through today', () => {
  const history = [
    { time: asOf - 32 * DAY, rating: 1300 },
    { time: asOf - 22 * DAY, rating: 1330 },
    { time: asOf - 3 * DAY, rating: 1340 }
  ];
  const points = ratingTimeline(history, '30', asOf, 1350);
  expect(points[0]).toStrictEqual({ time: asOf - 30 * DAY, rating: 1300 });
  expect(points.at(-1)?.time).toBe(asOf);
  expect(
    points.every((point, i) => !i || point.time > points[i - 1].time)
  ).toBeTruthy();

  for (const point of points) {
    const expected =
      point.time < history[1].time
        ? 1300
        : point.time < history[2].time
          ? 1330
          : 1350;
    expect(point.rating).toBe(expected);
  }

  expect(history[2].rating).toBe(1340);
});

test('profile preload returns all saved years in one request and backfills only cache misses', async () => {
  vi.setSystemTime((asOf + 300) * 1000);
  const summary = calculateRecent([], 'example', asOf);
  const history = new Map([['2024-01', summary]]);
  const { request, fetchPerformance } = await performanceApi();
  vi.mocked(getCachedPerformance).mockImplementation(
    async (username, before) => {
      expect(username).toBe('example');

      return before ? history.get(before) : summary;
    }
  );
  vi.mocked(getCachedRatingPages).mockImplementation(async () =>
    Array.from(history, ([before, { ratings }]) => ({ before, ratings }))
  );
  vi.mocked(cachePerformance).mockImplementation(async (_, data, before) => {
    assert(before);
    history.set(before, data);
  });
  fetchPerformance.mockResolvedValue(
    calculateRecent(
      [
        game(400, 'win', {
          white: { username: 'example', result: 'win', rating: 1234 }
        })
      ],
      'example',
      asOf
    )
  );

  const profile = { since: '2023-03' };
  const cold = await request<PlayerPerformance>(profile);
  expect(cold.body.history).toStrictEqual([
    { before: '2025-01' },
    { before: '2024-01', ratings: summary.ratings }
  ]);
  expect(cold.headers['Cache-Control']).toBe('no-store');
  expect(fetchPerformance).not.toHaveBeenCalled();
  const page = await request({ before: '2025-01' });
  expect(page.headers['Cache-Control']).toMatch(/private.*immutable/);
  const warm = await request<PlayerPerformance>(profile);
  expect(warm.body.history).toStrictEqual([
    { before: '2025-01', ratings: page.body },
    { before: '2024-01', ratings: summary.ratings }
  ]);
  expect(warm.body.history[0].ratings?.chess_rapid[0].rating).toBe(1234);
  expect(warm.headers['Cache-Control']).toBe('private, max-age=3300');
  expect(
    (await request<PlayerPerformance>({ since: '2025-01' })).body.history
  ).toStrictEqual([]);

  for (const query of [
    { since: '2023-00' },
    { since: ['2023-03'] },
    { ...profile, before: '2024-01' }
  ]) {
    expect((await request(query)).statusCode).toBe(400);
  }

  expect(vi.mocked(getCachedRatingPages).mock.calls).toStrictEqual([
    ['example'],
    ['example']
  ]);
  const preload = await request<OverviewPerformance>({ saved: '1' });
  expect(preload.headers['Cache-Control']).toBe('private, max-age=3300');
  expect(preload.body.winStreaks).toStrictEqual(summary.winStreaks);
  expect(preload.body.saved).toStrictEqual(warm.body.history);
  expect(getCachedRatingPages).toHaveBeenCalledTimes(3);
  expect(fetchPerformance.mock.calls.map(([, before]) => before)).toStrictEqual(
    ['2025-01']
  );
});

test('a moving cutoff reuses overlapping cached years without duplicate ratings', () => {
  const empty = calculateRecent([], 'example', asOf).ratings;
  const first = { time: Date.UTC(2023, 11, 28) / 1000, rating: 1100 };
  const second = { time: Date.UTC(2024, 0, 1) / 1000, rating: 1150 };
  const pages: RatingPage[] = [
    { before: '2024-02', ratings: { ...empty, chess_blitz: [first, second] } },
    { before: '2025-01', ratings: { ...empty, chess_blitz: [second] } },
    {
      before: '2023-02',
      ratings: { chess_blitz: empty.chess_blitz } as RatingHistory
    },
    { before: 'invalid', ratings: empty }
  ];
  const history = resolveRatingPages(asOf, '2022-05', pages);
  const saved = resolveRatingPages(asOf, undefined, pages);
  expect(saved).toStrictEqual(history.filter(page => page.ratings));
  expect(resolveRatingPages(asOf, '2022-05', saved)).toStrictEqual(history);
  expect(history.map(page => page.before)).toStrictEqual([
    '2025-01',
    '2024-02',
    '2023-02'
  ]);
  expect(history[0].ratings?.chess_blitz).toStrictEqual([second]);
  expect(history[1].ratings?.chess_blitz).toStrictEqual([first]);
  expect(history[2].ratings).toBeUndefined();
  expect(pages[0].ratings?.chess_blitz.length).toBe(2);
});

test('a failed bulk cache read still returns recent stats and requests missing pages individually', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const summary = calculateRecent([], 'example', asOf);
  const { request } = await performanceApi();
  vi.mocked(getCachedPerformance).mockResolvedValue(summary);
  vi.mocked(getCachedRatingPages).mockRejectedValue(new Error('unavailable'));
  const response = await request({ since: '2023-01' });
  expect(response.statusCode).toBe(200);
  expect(response.body).toStrictEqual({
    ...summary,
    history: [{ before: '2025-01' }, { before: '2024-01' }]
  });
  expect(response.headers['Cache-Control']).toBe('no-store');
  const preload = await request({ saved: '1' });
  expect(preload.body).toStrictEqual({ ...summary, saved: [] });
  expect(preload.headers['Cache-Control']).toBe('no-store');
});

test('a saved year bridges the next monthly cutoff without refetching archives', () => {
  const month = Date.UTC(2025, 0, 1) / 1000;
  const january = calculateRecent([], 'example', asOf);
  const last = { time: month + 600, rating: 1100 };
  january.ratings.chess_rapid = [
    { time: month, rating: 1000 },
    last,
    { time: month + 40 * 86400, rating: 1200 },
    { time: asOf, rating: 1300 }
  ];
  const archive = archiveRecentYear(january, []);
  assert(archive);
  expect(archive.before).toBe('2026-01');
  expect(archive.ratings.chess_rapid).toStrictEqual([
    last,
    january.ratings.chess_rapid[2]
  ]);
  expect(january.ratings.chess_rapid).toHaveLength(4);
  const previous = {
    before: '2025-01',
    ratings: calculateRecent([], 'example', asOf).ratings
  };
  const february = calculateRecent([], 'example', Date.UTC(2026, 1, 5) / 1000);
  const cached = [previous, archive];
  expect(archiveRecentYear(february, cached)).toBe(undefined);
  const history = resolveRatingPages(february.timestamp, '2024-01', cached);
  expect(history[0].ratings?.chess_rapid).toStrictEqual([last]);
  expect(history[1]).toStrictEqual(previous);
  expect(history).toHaveLength(2);

  const shortYear = calculateRecent(
    [],
    'example',
    Date.UTC(2025, 0, 31) / 1000
  );
  expect(archiveRecentYear(shortYear, [])).toBe(undefined);
});

test('history, performance and streaks recover verified games from a listed 404', async () => {
  const url = 'https://api.chess.com/pub/player/example/games/2025/12';
  const pgn = ['abc-123', '42']
    .map(
      id =>
        '[Event "Live Chess"]\n[White "Example"]\n[Black "Opponent"]\n' +
        '[Link "https://www.chess.com/game/live/' +
        id +
        '"]\n\n1. e4 1-0'
    )
    .join('\n\n');
  const win = game(7, 'win', { uuid: 'abc-123' });
  const unrated = game(6, 'resigned', {
    rated: false,
    url: 'https://www.chess.com/game/live/42'
  });
  let games = [win];
  let requests = 0;
  vi.mocked(upstream).mockImplementation(async path => {
    if (path === url)
      return Response.json({ message: 'Internal error' }, { status: 404 });

    if (path.endsWith('/archives')) return Response.json({ archives: [url] });

    if (path === url + '/pgn') return new Response(pgn);

    if (path.endsWith('/opponent/games/2025/12')) {
      requests++;

      return Response.json({ games });
    }

    return Response.json({ games: [] });
  });
  const { fetchGameArchive: history } =
    await import('@/server/services/history');
  // Exercise both recovery paths without reusing a verified month.
  resetServer();
  const { default: recent } = await import('@/server/chesscom/performance');
  const recover = (username: string) => recent(username, undefined, true);
  const load = () => history('EXAMPLE', '2025-12');
  await expect(recent('example')).rejects.toThrow(
    /Monthly archive unavailable/
  );
  expect(requests).toBe(0);

  for (const fn of [load, recover]) {
    await expect(fn('example')).rejects.toThrow(/PGN recovery failed/);
  }

  games = [win, unrated];
  expect((await load())?.games).toHaveLength(1);
  const result = await recover('example');
  expect(result.periods['90'].chess_rapid?.record.win).toBe(1);
  expect(result.winStreaks.chess_rapid).toStrictEqual({
    current: 1,
    since: win.end_time
  });
  expect(requests).toBe(4);
});
