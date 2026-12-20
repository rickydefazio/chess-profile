import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTs, responseRecorder } from './helpers.mjs';

const modes = loadTs('src/domain/modes.ts');
const { overviewSelection, overviewUrl } = loadTs(
  'src/features/overview/routing.ts'
);
const { historyQuery, historySelection } = loadTs(
  'src/features/history/routing.ts'
);
const { compareUrl } = loadTs('src/lib/compareUrl.ts');
const { parseCompareSelection } = loadTs('src/features/compare/routing.ts');
const { compactGame } = loadTs('src/server/chesscom/gameDetails.ts');
const { fetchProfile, fetchArchive } = loadTs('src/lib/api/playerRequests.ts');

const formats = [
  ['chess_rapid', 'rapid', 'Rapid'],
  ['chess_blitz', 'blitz', 'Blitz'],
  ['chess_bullet', 'bullet', 'Bullet']
];

const game = {
  white: { username: 'Example', result: 'win', rating: 1350 },
  black: { username: 'Other', result: 'resigned' },
  end_time: 1700000000,
  time_class: 'rapid',
  time_control: '600',
  pgn: '[Opening "Test Opening"]\n1. e4 e5',
  rules: 'chess',
  rated: true
};

test('each format has the same label, ID and slug across routes and archives', () => {
  const query = url =>
    Object.fromEntries(new URL(url, 'https://example.org').searchParams);
  assert.deepEqual(
    modes.GAME_MODES,
    formats.map(([mode]) => mode)
  );

  for (const [mode, slug, label] of formats) {
    assert.equal(modes.isGameMode(mode), true);
    assert.equal(modes.gameModeLabel(mode), label);
    assert.equal(modes.gameModeSlug(mode), slug);
    assert.equal(modes.parseGameMode(slug), mode);
    assert.equal(compactGame({ ...game, time_class: slug }).mode, mode);
    const overview = query(overviewUrl('Example', mode));
    const history = historyQuery({}, '2025-04', mode);
    const compare = query(compareUrl('Example', 'Other', mode));

    for (const link of [overview, history, compare])
      assert.equal(link.mode, slug);

    assert.equal(overviewSelection(overview).mode, mode);
    assert.equal(historySelection(history, '2026-01').mode, mode);
    assert.equal(parseCompareSelection(compare).mode, mode);
  }
});

test('unsupported formats and inherited names cannot become game modes', () => {
  for (const value of [
    null,
    ['rapid'],
    'all',
    'puzzles',
    'daily',
    'chess_daily',
    'constructor',
    '__proto__'
  ]) {
    assert.equal(modes.isGameMode(value), false);
    assert.equal(modes.parseGameMode(value), undefined);
  }

  assert.equal(overviewSelection({ mode: 'puzzles' }).mode, 'puzzles');
  assert.equal(historySelection({ mode: 'puzzles' }, '2026-01').mode, 'all');
  assert.equal(parseCompareSelection({ mode: 'puzzles' }).mode, 'chess_rapid');
});

const profile = {
  username: 'Example',
  url: 'https://www.chess.com/member/example',
  last_online: 1700000000
};
const format = (current, peak) => ({
  last: { rating: current },
  best: { rating: peak },
  record: { win: 4, loss: 1, draw: 2 }
});
const stats = {
  chess_rapid: format(1500, 1600),
  chess_blitz: format(1500, 1700),
  chess_bullet: format(1450, 1800),
  puzzle_rush: { best: { score: 0, total_attempts: 1 } },
  tactics: { highest: { rating: 1820 } }
};

test('profile API and Firestore retain their format while the client maps player and puzzle data', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1700000000000 });
  let stored;
  const upstream = t.mock.fn(async url =>
    Response.json(url.endsWith('/stats') ? stats : profile)
  );
  const handler = loadTs('src/pages/api/profile.ts', {
    '@/server/cache/profiles': {
      getPlayer: async () => stored,
      cachePlayer: async document => {
        stored = document;
      }
    },
    '@/server/chesscom/fetchWithRetry': upstream
  }).default;
  t.mock.method(globalThis, 'fetch', async () => {
    const res = responseRecorder();
    await handler({ method: 'GET', query: { username: 'example' } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body, stored.data);

    return Response.json(res.body);
  });
  const player = await fetchProfile('example');
  assert.deepEqual(await fetchProfile('example'), player);
  assert.equal(upstream.mock.callCount(), 2);
  assert.equal(stored.data.profile.last_online, profile.last_online);
  assert.deepEqual(stored.data.stats.puzzle_rush, stats.puzzle_rush);
  assert.equal(player.profile.lastOnline, profile.last_online);
  assert.equal('last_online' in player.profile, false);
  assert.equal('puzzle_rush' in player.stats, false);
  assert.deepEqual(player.stats.puzzleRush.best, {
    score: 0,
    totalAttempts: 1
  });
  assert.deepEqual(player.stats.tactics, stats.tactics);
  assert.deepEqual(player.stats.calculatedStats.records, {
    wins: 12,
    losses: 3,
    draws: 6
  });
  assert.deepEqual(player.stats.calculatedStats.bestRating, {
    type: 'chess_rapid',
    rating: 1500
  });
  const { getHighestPeakRating } = loadTs('src/domain/statistics.ts');
  assert.equal(getHighestPeakRating(player.stats).type, 'chess_bullet');

  stored.data.stats.calculatedStats.records.wins = -1;
  assert.deepEqual(await fetchProfile('example'), player);
  assert.equal(upstream.mock.callCount(), 4);
});

test('malformed optional fields fail before a profile is cached or rendered', async t => {
  t.mock.method(console, 'error', () => {});
  const cachePlayer = t.mock.fn(async () => {});

  for (const [identity, statistics] of [
    [{ ...profile, last_online: 'yesterday' }, stats],
    [{ ...profile, location: {} }, stats],
    [
      profile,
      { chess_rapid: { ...format(1000, 1500), best: { rating: '1500' } } }
    ],
    [profile, { tactics: { highest: [] } }],
    [profile, { puzzle_rush: { best: { score: 10, total_attempts: -1 } } }]
  ]) {
    const handler = loadTs('src/pages/api/profile.ts', {
      '@/server/cache/profiles': { getPlayer: async () => null, cachePlayer },
      '@/server/chesscom/fetchWithRetry': async url =>
        Response.json(url.endsWith('/stats') ? statistics : identity)
    }).default;
    const res = responseRecorder();
    await handler({ method: 'GET', query: { username: 'example' } }, res);
    assert.equal(res.statusCode, 502);
    assert.equal(res.headers['Cache-Control'], 'no-store');
  }

  assert.equal(cachePlayer.mock.callCount(), 0);
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ profile, stats })
  );
  await assert.rejects(fetchProfile('example'), /Invalid profile response/);
});

test('a malformed game rejects the whole month and a retry can cache the verified result', async () => {
  let calls = 0;
  const month = loadTs('src/server/chesscom/archives.ts', {
    '@/server/chesscom/fetchWithRetry': async () =>
      Response.json({
        games: ++calls === 1 ? [game, { ...game, pgn: 42 }] : [game]
      })
  }).default;
  const load = () => month('example', '2023-11', { recoverMissing: false });
  await assert.rejects(load(), /Invalid game archive/);
  const [saved] = (await load()).games;
  assert.equal(saved.endTime, game.end_time);
  assert.equal(saved.timeControl, game.time_control);
  assert.equal(saved.opening, 'Test Opening');
  assert.equal(saved.moves, 1);

  for (const field of ['end_time', 'time_control', 'time_class', 'pgn'])
    assert.equal(field in saved, false);

  assert.equal((await load()).games[0].mode, saved.mode);
  assert.equal(calls, 2);
});

test('browser clients reject invalid nested game and performance data', async t => {
  const { archiveGames } = loadTs('src/server/services/history.ts');
  const [row] = archiveGames(
    [compactGame(game)],
    'example',
    '2023-11',
    game.end_time
  );
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ games: [row, { ...row, mode: 'chess_daily' }] })
  );
  await assert.rejects(
    fetchArchive('archive', new AbortController().signal),
    /Invalid game history/
  );

  const summary = loadTs('src/domain/performance.ts').default(
    [],
    'example',
    game.end_time
  );
  const { parseOverviewPerformance } = loadTs('src/lib/api/performanceData.ts');
  assert.deepEqual(parseOverviewPerformance(summary).saved, []);

  for (const fields of [
    { hasOlderArchives: 'false' },
    { saved: [null] },
    { saved: [{ before: '2023-11', ratings: {} }] },
    { saved: [{ before: '2023-15', ratings: summary.ratings }] },
    { winStreaks: {} }
  ])
    assert.throws(() => parseOverviewPerformance({ ...summary, ...fields }));
});
