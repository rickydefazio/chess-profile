import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { loadTs, responseRecorder } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { Settings } = require('luxon');
const { renderToStaticMarkup } = require('react-dom/server');

const { compactGame } = loadTs('src/server/chesscom/gameDetails.ts');
const calculateRecentPerformance = loadTs('src/domain/performance.ts').default;
const calculateRecent = (games, username, timestamp) =>
  calculateRecentPerformance(games.map(compactGame), username, timestamp);
const { calculatePerformance } = loadTs('src/domain/statistics.ts');
const asOf = Date.UTC(2026, 0, 5, 12) / 1000;
const game = (daysAgo, result = 'win', options = {}) => ({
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
  assert.equal(calculatePerformance(periods['7']).totalGames, 1);
  assert.equal(calculatePerformance(periods['30']).totalGames, 2);
  assert.equal(calculatePerformance(periods['90']).totalGames, 3);
  assert.equal(calculatePerformance(periods['365']).totalGames, 5);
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
  assert.deepEqual(calculatePerformance(periods['7']), {
    wins: 1,
    losses: 2,
    draws: 1,
    totalGames: 4,
    winPercentage: 25
  });
  assert.equal(periods['7'].chess_rapid.record.draw, 1);
  assert.equal(periods['7'].chess_blitz.record.loss, 1);
  assert.equal(periods['7'].chess_bullet.record.loss, 1);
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
  assert.equal(calculatePerformance(periods['7']).draws, 6);
  assert.equal(calculatePerformance(periods['7']).losses, 5);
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
    assert.deepEqual(calculatePerformance(records), {
      wins: 0,
      losses: 0,
      draws: 0,
      totalGames: 0,
      winPercentage: null
    });
  }
});

test('a sparse year reads one index and only active months, including both boundaries', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: asOf * 1000 });
  const calls = [];
  const prefix = 'https://api.chess.com/pub/player/example/games/';
  const getRecent = loadTs('src/server/chesscom/performance.ts', {
    '@/server/chesscom/fetchWithRetry': async url => {
      calls.push(url.slice(prefix.length));

      if (url.endsWith('/archives'))
        return Response.json({
          archives: ['2024/12', '2025/01', '2026/01'].map(key => prefix + key)
        });

      return Response.json({
        games: [game(url.endsWith('2026/01') ? 1 : 365)]
      });
    }
  }).default;
  const result = await getRecent('example');
  assert.deepEqual(calls, ['archives', '2026/01', '2025/01']);
  assert.equal(calculatePerformance(result.periods['90']).wins, 1);
  assert.equal(calculatePerformance(result.periods['365']).wins, 2);
  assert.equal(result.timestamp, asOf);
});

test('a lagging index cannot hide the first game of the current month', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: asOf * 1000 });
  const calls = [];
  const recent = loadTs('src/server/chesscom/performance.ts', {
    '@/server/chesscom/fetchWithRetry': async url => {
      calls.push(url.split('/games/')[1]);

      return Response.json(
        url.endsWith('/archives') ? { archives: [] } : { games: [game(1)] }
      );
    }
  }).default;
  const result = await recent('example');
  assert.deepEqual(calls, ['archives', '2026/01']);
  assert.equal(result.winStreaks.chess_rapid.current, 1);
});

test('failed or malformed archives reject the entire summary', async () => {
  for (const response of [
    { status: 429, ok: false },
    { status: 200, ok: true, json: async () => ({}) }
  ]) {
    const getRecent = loadTs('src/server/chesscom/performance.ts', {
      '@/server/chesscom/fetchWithRetry': async () => response
    }).default;
    await assert.rejects(() => getRecent('example'));
  }
});

test('performance API uses a fresh cache and validates requests before fetching', async () => {
  const cached = calculateRecent([], 'example', asOf);
  let fetched = false;
  const handler = loadTs('src/pages/api/performance.ts', {
    '@/server/cache/performance': { getCachedPerformance: async () => cached },
    '@/server/cache/isCacheFresh': () => true,
    '@/server/chesscom/performance': async () => {
      fetched = true;

      throw new Error('Unexpected fetch');
    }
  }).default;
  const response = responseRecorder();
  await handler({ method: 'GET', query: { username: 'EXAMPLE' } }, response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, cached);
  assert.equal(fetched, false);

  for (const username of [undefined, ['example'], '', '../bad']) {
    const response = responseRecorder();
    await handler({ method: 'GET', query: { username } }, response);
    assert.equal(response.statusCode, 400);
  }

  const invalidMethod = responseRecorder();
  await handler(
    { method: 'POST', query: { username: 'example' } },
    invalidMethod
  );
  assert.equal(invalidMethod.statusCode, 405);
  assert.equal(invalidMethod.headers.Allow, 'GET');
});

test('performance API refreshes expired summaries and caches only successful results', async () => {
  const performance = calculateRecent([], 'example', asOf);
  let saved;
  const handler = loadTs('src/pages/api/performance.ts', {
    '@/server/cache/performance': {
      getCachedPerformance: async () => ({ timestamp: 1 }),
      cachePerformance: async (username, data) => {
        saved = { username, data };
      }
    },
    '@/server/cache/isCacheFresh': () => false,
    '@/server/chesscom/performance': async () => performance
  }).default;
  const response = responseRecorder();
  await handler({ method: 'GET', query: { username: 'EXAMPLE' } }, response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(saved, { username: 'example', data: performance });
});

test('performance API refreshes fresh caches that lack the yearly period', async () => {
  const performance = calculateRecent([], 'example', asOf);
  const cached = structuredClone(performance);
  delete cached.periods['365'];
  let saved;
  const handler = loadTs('src/pages/api/performance.ts', {
    '@/server/cache/performance': {
      getCachedPerformance: async () => cached,
      cachePerformance: async (_username, data) => {
        saved = data;
      }
    },
    '@/server/cache/isCacheFresh': () => true,
    '@/server/chesscom/performance': async () => performance
  }).default;
  const response = responseRecorder();
  await handler({ method: 'GET', query: { username: 'example' } }, response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, performance);
  assert.deepEqual(saved, performance);
});

test('performance API returns 502 without caching a failed archive lookup', async t => {
  t.mock.method(console, 'error', () => {});
  let saved = false;
  const handler = loadTs('src/pages/api/performance.ts', {
    '@/server/cache/performance': {
      getCachedPerformance: async () => null,
      cachePerformance: async () => {
        saved = true;
      }
    },
    '@/server/chesscom/performance': async () => {
      throw new Error('Upstream unavailable');
    }
  }).default;
  const response = responseRecorder();
  await handler({ method: 'GET', query: { username: 'example' } }, response);
  assert.equal(response.statusCode, 502);
  assert.equal(saved, false);
});

test('cache outages do not prevent fresh performance from being returned', async t => {
  t.mock.method(console, 'error', () => {});
  const performance = calculateRecent([], 'example', asOf);
  const handler = loadTs('src/pages/api/performance.ts', {
    '@/server/cache/performance': {
      getCachedPerformance: async () => {
        throw new Error('Cache read unavailable');
      },
      cachePerformance: async () => {
        throw new Error('Cache write unavailable');
      }
    },
    '@/server/chesscom/performance': async () => performance
  }).default;
  const response = responseRecorder();
  await handler({ method: 'GET', query: { username: 'example' } }, response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, performance);
});

test('unknown results break streaks without adding a record or a History row', () => {
  const { archiveGames } = loadTs('src/server/services/history.ts');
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
  assert.deepEqual(periods['7'].chess_rapid.record, {
    win: 2,
    loss: 0,
    draw: 0
  });
  assert.deepEqual(winStreaks.chess_rapid, { current: 1, since: asOf - 86400 });
  const rows = archiveGames(games, 'EXAMPLE', '2026-01', asOf);
  assert.deepEqual(
    rows.map(row => row.timestamp),
    [asOf - 86400, asOf - 3 * 86400]
  );
});

test('win streaks count each mode independently within the last 90 days', async t => {
  const previousNow = Settings.now;
  Settings.now = () => asOf * 1000;
  t.after(() => {
    Settings.now = previousNow;
  });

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
  const { createPerformanceSummary } = loadTs('src/domain/performance.ts');
  const summary = createPerformanceSummary('EXAMPLE', asOf);

  for (const games of Object.values(months))
    summary.add((games ?? []).map(compactGame));

  assert.deepEqual(summary.finish().winStreaks, {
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
  assert.deepEqual(winStreaks.chess_rapid, { current: 1, since: cutoff });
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
  assert.deepEqual(winStreaks.chess_blitz, {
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
  let cached = {
    timestamp: asOf,
    data: { winStreak: { current: 7, since: asOf } }
  };
  const calls = [];
  const handler = loadTs('src/pages/api/profile.ts', {
    '@/server/cache/profiles': {
      getPlayer: async () => cached,
      cachePlayer: async document => {
        cached = document;
      }
    },
    '@/server/chesscom/fetchWithRetry': async url => {
      calls.push(url);

      return Response.json(
        url.endsWith('/stats') ? stats : { username: 'Example', url }
      );
    }
  }).default;

  for (let request = 0; request < 2; request++) {
    const response = responseRecorder();
    await handler({ method: 'GET', query: { username: 'EXAMPLE' } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal('winStreaks' in response.body, false);
    assert.deepEqual(response.body.stats.chess_rapid.best, best);
    assert.deepEqual(cached.data, response.body);
  }

  const base = 'https://api.chess.com/pub/player/example';
  assert.deepEqual(calls, [base, base + '/stats']);
});

test('rating and streak are static mode-specific values independent of the period', () => {
  const router = {
    pathname: '/',
    asPath: '/?username=example&mode=all',
    isReady: true,
    query: { username: 'example', mode: 'all' },
    push(url) {
      router.asPath = url;
      router.query = Object.fromEntries(
        new URL(url, 'https://example.org').searchParams
      );
    },
    replace() {}
  };
  const history = {};
  const PlayerOverview = loadTs(
    'src/features/overview/components/PlayerOverview.tsx',
    {
      'next/router': { useRouter: () => router },
      react: {
        ...require('react'),
        useRef: current => ({ current }),
        useEffect() {}
      },
      'next/image': () => null,
      '../../../../public/defaultImage.jpg': '',
      '@/components/CopyLinkButton': () => null,
      '@/features/overview/hooks/useRecentPerformance': () => ({
        ...history,
        data: {
          winStreaks,
          periods: {
            7: { chess_rapid: { record: { win: 6, draw: 1, loss: 1 } } }
          }
        }
      })
    }
  ).default;
  const winStreaks = {
    chess_rapid: { current: 3, since: Date.UTC(2026, 11, 5) / 1000 },
    chess_blitz: { current: 1, since: Date.UTC(2026, 11, 21) / 1000 },
    chess_bullet: { current: 0, since: null }
  };
  const renderCard = () =>
    PlayerOverview({
      username: 'example',
      player: {
        profile: { username: 'example' },
        stats: {
          chess_rapid: {
            last: { rating: 1800 },
            record: { win: 33, draw: 5, loss: 2 }
          }
        }
      }
    });

  const find = (node, matches) => {
    if (Array.isArray(node))
      return node.map(child => find(child, matches)).find(Boolean);

    if (!node?.props) return undefined;

    return matches(node) ? node : find(node.props.children, matches);
  };

  const select = mode => {
    const filter = find(
      renderCard(),
      node => node.props['aria-label'] === 'Game Format'
    );
    filter.props.onValueChange(mode);
  };

  const renderSection = name => {
    const section = find(renderCard(), node => node.type.name === name);

    return section.type(section.props);
  };

  const metric = label =>
    find(renderSection('GameMetrics'), node => node.props.label === label);
  const ratingHistory = () => renderSection('RatingHistory');

  assert.equal(metric('Win Streak'), undefined);
  assert.equal(metric('Rating'), undefined);
  assert.equal(metric('Games').props.value, '40');
  const prompt = () =>
    find(
      ratingHistory(),
      node => node.props['aria-label'] === 'Rating History'
    );
  const promptHtml = renderToStaticMarkup(prompt());
  assert.match(promptHtml, />Rating History<\/h2>/);
  assert.match(promptHtml, /Choose a format to see your rating journey/);

  for (const mode of ['Rapid', 'Blitz', 'Bullet'])
    assert.ok(promptHtml.includes(mode));

  for (const [key, count, detail] of [
    ['chess_rapid', 3, 'Since Dec 5th, 2026'],
    ['chess_blitz', 1, 'Since Dec 21st, 2026'],
    ['chess_bullet', 0, 'No Active Streak']
  ]) {
    select(key);
    assert.equal(prompt(), undefined);
    const streak = metric('Win Streak');
    assert.equal(streak.props.value, String(count));
    assert.equal(streak.props.detail, detail);
    assert.equal(streak.props.filled, count >= 3);

    for (const label of ['Rating', 'Win Streak']) {
      const html = renderToStaticMarkup(metric(label));
      assert.ok(html.includes(label));
      assert.doesNotMatch(
        html,
        /<button|aria-haspopup|role="button"|tabindex/i
      );
    }
  }

  select('chess_rapid');
  history.loadingOlder = true;
  const pending = ratingHistory();
  assert.equal(
    find(pending, node => node.props.mode === 'chess_rapid'),
    undefined
  );
  const placeholder = tree =>
    find(tree, node => Object.hasOwn(node.props, 'retry'));
  const loadingHtml = renderToStaticMarkup(placeholder(pending));
  assert.match(loadingHtml, />Rating History<\/h2>/);
  assert.match(loadingHtml, /Loading rating history/);
  assert.match(loadingHtml, /data-slot="skeleton"/);
  assert.equal(metric('Games').props.value, '40');
  assert.equal(metric('Win Streak').props.value, '3');
  history.error = true;
  let attempts = 0;

  history.retry = () => {
    attempts++;
  };

  const failed = placeholder(ratingHistory());
  const failedHtml = renderToStaticMarkup(failed);
  const retry = find(
    failed.type(failed.props),
    node => node.props.children === 'Try Again'
  );
  retry.props.onClick();
  assert.equal(attempts, 1);
  assert.match(failedHtml, /Rating History Is Unavailable.*Try Again/);
  assert.equal(metric('Win Streak').props.value, '3');
  assert.doesNotMatch(failedHtml, /data-slot="skeleton"/);
  history.loadingOlder = false;
  history.error = false;
  assert.equal(
    find(ratingHistory(), node => node.props.mode === 'chess_rapid').props
      .period,
    'all'
  );
  const period = find(
    renderCard(),
    node => node.props['aria-label'] === 'Time Period'
  );
  period.props.onChange({ target: { value: '7' } });
  assert.equal(metric('Games').props.value, '8');
  assert.equal(metric('Win Rate').props.value, '75.0%');
  assert.equal(metric('Win Streak').props.value, '3');
  assert.equal(metric('Win Streak').props.detail, 'Since Dec 5th, 2026');
  assert.equal(metric('Rating').props.value, '1,800');
  select('all');
  assert.equal(metric('Win Streak'), undefined);
  assert.equal(metric('Rating'), undefined);
  const blitz = find(
    prompt(),
    node => node.props.onClick && node.props.children.includes('Blitz')
  );
  blitz.props.onClick();
  const chart = find(
    ratingHistory(),
    node => node.props.mode === 'chess_blitz'
  );
  assert.equal(chart.props.period, '7');
  assert.equal(prompt(), undefined);
});

test('performance shows static counts for supported modes without dialog controls', () => {
  const Performance = loadTs(
    'src/features/overview/components/PerformanceBreakdown.tsx'
  ).default;
  const summary = calculatePerformance({
    chess_rapid: { record: { win: 12, draw: 0, loss: 3 } },
    chess_blitz: { record: { win: 0, draw: 2, loss: 4 } },
    chess_daily: { record: { win: 9, draw: 9, loss: 9 } }
  });
  const html = renderToStaticMarkup(Performance({ summary }));
  assert.doesNotMatch(html, /<button|aria-haspopup|role="button"|tabindex/i);

  for (const [label, count] of [
    ['Wins', 12],
    ['Draws', 2],
    ['Losses', 7]
  ]) {
    assert.match(html, new RegExp(`${label}</dt><dd[^>]*>${count}</dd>`));
  }
});

test('performance shows proportional outcomes and avoids percentages for empty records', () => {
  const Performance = loadTs(
    'src/features/overview/components/PerformanceBreakdown.tsx'
  ).default;
  const render = records =>
    renderToStaticMarkup(
      Performance({ summary: calculatePerformance(records) })
    );
  const html = render({
    chess_blitz: { record: { win: 5, draw: 1, loss: 2 } }
  });

  for (const [count, percent] of [
    [5, '62.5%'],
    [1, '12.5%'],
    [2, '25.0%']
  ]) {
    assert.ok(html.includes(`flex:${count}`));
    assert.ok(html.includes(percent));
  }

  const winsOnly = render({
    chess_bullet: { record: { win: 1000, draw: 0, loss: 0 } }
  });
  assert.match(winsOnly, /1,000/);
  assert.match(winsOnly, /100\.0%/);
  assert.match(render({}), /No games/);
  assert.doesNotMatch(render({}), /%|NaN/);
});

test('rating series uses the selected player, mode and rolling window in time order', () => {
  const { ratingTimeline } = loadTs('src/domain/ratings.ts');
  const rated = (daysAgo, rating, options) =>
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
  const series = period =>
    ratingTimeline(ratings.chess_rapid, period, asOf)
      .map(point => point.rating)
      .filter((rating, index, values) => rating !== values[index - 1]);
  assert.deepEqual(series('7'), [1190, 1195, 1200, 1215]);
  assert.deepEqual(series('30'), [1170, 1190, 1195, 1215]);
  assert.deepEqual(series('365'), [1000, 1170, 1190, 1195, 1215]);
  assert.deepEqual(series('all'), [1000, 1170, 1190, 1195, 1215]);
  assert.deepEqual(ratings.chess_blitz, [
    { time: game(2).end_time, rating: 900 }
  ]);
  assert.deepEqual(ratings.chess_bullet, []);
});

test('historical pages cover twelve complete months before the cursor', async () => {
  const calls = [];
  const getRecent = loadTs('src/server/chesscom/performance.ts', {
    '@/server/chesscom/fetchWithRetry': async url => {
      if (url.endsWith('/archives')) return new Response(null, { status: 503 });

      calls.push(url.slice(-7));

      return { ok: true, json: async () => ({ games: [] }) };
    }
  }).default;
  await getRecent('example', '2024-03');
  assert.equal(calls.length, 12);
  assert.equal(calls[0], '2024/02');
  assert.equal(calls[11], '2023/03');
});

test('performance API refreshes pre-chart caches and separates historical pages', async () => {
  const summary = calculateRecent([], 'example', asOf);
  const cache = new Map([
    [undefined, { periods: summary.periods, timestamp: asOf }]
  ]);
  const requests = [];
  const handler = loadTs('src/pages/api/performance.ts', {
    '@/server/cache/performance': {
      getCachedPerformance: async (_, before) => cache.get(before),
      cachePerformance: async (_, data, before) => cache.set(before, data)
    },
    '@/server/cache/isCacheFresh': () => true,
    '@/server/chesscom/performance': async (_, before) => {
      requests.push(before);

      return summary;
    }
  }).default;

  const request = async before => {
    const response = responseRecorder();
    await handler(
      { method: 'GET', query: { username: 'example', before } },
      response
    );

    return response;
  };

  assert.deepEqual((await request()).body, summary);
  assert.deepEqual((await request('2023-02')).body, summary.ratings);
  assert.deepEqual((await request('2023-02')).body, summary.ratings);

  for (const invalid of ['2023-13', '2099-01', '../bad', ['2022-01']]) {
    assert.equal((await request(invalid)).statusCode, 400);
  }

  assert.deepEqual(requests, [undefined, '2023-02']);
});

test('rating chart shows changes and flat lines, keeping the empty state for unrated modes', () => {
  const { createElement } = require('react');
  const RatingChart = loadTs(
    'src/features/overview/components/RatingChart.tsx'
  ).default;
  const render = (ratings, currentRating) =>
    renderToStaticMarkup(
      createElement(RatingChart, {
        currentRating,
        profile: { username: 'example' },
        mode: 'chess_rapid',
        period: '7',
        recent: calculateRecent(
          ratings.map((rating, i) =>
            game(i, 'win', {
              white: { username: 'Example', rating, result: 'win' }
            })
          ),
          'example',
          asOf
        )
      })
    );
  const chart = render([1250, 1200]);
  assert.match(chart, />Rating History<\/h2>/);
  assert.match(chart, /data-slot="chart"/);
  assert.match(chart, /\+50 Points/);
  assert.match(chart, /1,200 → 1,250/);
  assert.match(render([1200, 1250]), /-50 Points/);
  assert.match(render([1250]), /1,250 → 1,250/);
  assert.match(render([], 1700), /data-slot="chart"/);
  assert.match(render([], 1700), /1,700 → 1,700/);
  assert.match(render([], 1700), /0 Points/);
  assert.match(render([]), /No Rating Available for This Format/);
});

test('rating markers show the first high and low in the selected chart period', () => {
  const { Children } = require('react');
  const { ReferenceDot } = require('recharts');
  const RatingChart = loadTs(
    'src/features/overview/components/RatingChart.tsx'
  ).default;
  const point = (daysAgo, rating) => ({ time: game(daysAgo).end_time, rating });
  const ratings = [
    point(20, 1600),
    point(10, 1100),
    point(8, 1300),
    point(5, 1450),
    point(3, 1200),
    point(1, 1450)
  ];

  const markers = (period, chess_rapid = ratings) => {
    const chart = RatingChart({
      profile: {},
      mode: 'chess_rapid',
      period,
      recent: { timestamp: asOf, ratings: { chess_rapid } }
    });
    // Recharts only draws its SVG in the browser, so inspect the dot props.
    const dots = node =>
      Children.toArray(node.props?.children).flatMap(child => {
        if (child.type !== ReferenceDot) return dots(child);

        const { x, y, label } = child.props;
        assert.equal(label.value, y.toLocaleString('en-US'));

        return [{ time: x, rating: y, position: label.position }];
      });

    return dots(chart);
  };

  assert.deepEqual(markers('7'), [
    { ...point(5, 1450), position: 'right' },
    { ...point(3, 1200), position: 'left' }
  ]);
  assert.deepEqual(markers('30'), [
    { ...point(30, 1600), position: 'right' },
    { ...point(10, 1100), position: 'left' }
  ]);
  assert.deepEqual(markers('7', [point(3, 1300)]), []);
  assert.deepEqual(markers('7', []), []);
});

test('inactive periods span the full window at the current mode rating', () => {
  const { ratingTimeline, DAY } = loadTs('src/domain/ratings.ts');

  for (const period of ['7', '30', '90', '365', 'all']) {
    const joined = asOf - 500 * DAY;
    const start = period === 'all' ? joined : asOf - Number(period) * DAY;
    const points = ratingTimeline([], period, asOf, 1450, joined);
    assert.equal(points[0].time, start);
    assert.equal(points.at(-1).time, asOf);
    assert.ok(points.every(point => point.rating === 1450));
  }

  const previous = [{ time: asOf - 8 * DAY, rating: 1300 }];
  assert.ok(
    ratingTimeline(previous, '7', asOf, 1450).every(
      point => point.rating === 1450
    )
  );
  assert.deepEqual(ratingTimeline([], '7', asOf), []);
});

test('the timeline holds ratings across gaps and through today', () => {
  const { ratingTimeline, DAY } = loadTs('src/domain/ratings.ts');
  const history = [
    { time: asOf - 32 * DAY, rating: 1300 },
    { time: asOf - 22 * DAY, rating: 1330 },
    { time: asOf - 3 * DAY, rating: 1340 }
  ];
  const points = ratingTimeline(history, '30', asOf, 1350);
  assert.deepEqual(points[0], { time: asOf - 30 * DAY, rating: 1300 });
  assert.equal(points.at(-1).time, asOf);
  assert.ok(points.every((point, i) => !i || point.time > points[i - 1].time));

  for (const point of points) {
    const expected =
      point.time < history[1].time
        ? 1300
        : point.time < history[2].time
          ? 1330
          : 1350;
    assert.equal(point.rating, expected);
  }

  assert.equal(history[2].rating, 1340);
});

test('profile preload returns all saved years in one request and backfills only cache misses', async t => {
  t.mock.method(Date, 'now', () => (asOf + 300) * 1000);
  const summary = calculateRecent([], 'example', asOf);
  const history = new Map([['2024-01', summary]]);
  const fetched = [];
  const reads = [];
  const handler = loadTs('src/pages/api/performance.ts', {
    '@/server/cache/performance': {
      getCachedPerformance: async (username, before) => {
        assert.equal(username, 'example');

        return before ? history.get(before) : summary;
      },
      getCachedRatingPages: async username => {
        reads.push(username);

        return Array.from(history, ([before, { ratings }]) => ({
          before,
          ratings
        }));
      },
      cachePerformance: async (_, data, before) => history.set(before, data)
    },
    '@/server/chesscom/performance': async (_, before) => {
      fetched.push(before);

      return calculateRecent(
        [
          game(400, 'win', {
            white: { username: 'example', result: 'win', rating: 1234 }
          })
        ],
        'example',
        asOf
      );
    }
  }).default;

  const request = async query => {
    const response = responseRecorder();
    await handler(
      { method: 'GET', query: { username: 'Example', ...query } },
      response
    );

    return response;
  };

  const profile = { since: '2023-03' };
  const cold = await request(profile);
  assert.deepEqual(cold.body.history, [
    { before: '2025-01' },
    { before: '2024-01', ratings: summary.ratings }
  ]);
  assert.equal(cold.headers['Cache-Control'], 'no-store');
  assert.deepEqual(fetched, []);
  const page = await request({ before: '2025-01' });
  assert.match(page.headers['Cache-Control'], /private.*immutable/);
  const warm = await request(profile);
  assert.deepEqual(warm.body.history, [
    { before: '2025-01', ratings: page.body },
    { before: '2024-01', ratings: summary.ratings }
  ]);
  assert.equal(warm.body.history[0].ratings.chess_rapid[0].rating, 1234);
  assert.equal(warm.headers['Cache-Control'], 'private, max-age=3300');
  assert.deepEqual((await request({ since: '2025-01' })).body.history, []);

  for (const query of [
    { since: '2023-00' },
    { since: ['2023-03'] },
    { ...profile, before: '2024-01' }
  ]) {
    assert.equal((await request(query)).statusCode, 400);
  }

  assert.deepEqual(reads, ['example', 'example']);
  const preload = await request({ saved: '1' });
  assert.equal(preload.headers['Cache-Control'], 'private, max-age=3300');
  assert.deepEqual(preload.body.winStreaks, summary.winStreaks);
  assert.deepEqual(preload.body.saved, warm.body.history);
  assert.equal(reads.length, 3);
  assert.deepEqual(fetched, ['2025-01']);
});

test('a moving cutoff reuses overlapping cached years without duplicate ratings', () => {
  const resolveRatingPages = loadTs('src/domain/ratingPages.ts').default;
  const empty = calculateRecent([], 'example', asOf).ratings;
  const first = { time: Date.UTC(2023, 11, 28) / 1000, rating: 1100 };
  const second = { time: Date.UTC(2024, 0, 1) / 1000, rating: 1150 };
  const pages = [
    { before: '2024-02', ratings: { ...empty, chess_blitz: [first, second] } },
    { before: '2025-01', ratings: { ...empty, chess_blitz: [second] } },
    { before: '2023-02', ratings: { chess_blitz: [] } },
    { before: 'invalid', ratings: empty }
  ];
  const history = resolveRatingPages(asOf, '2022-05', pages);
  const saved = resolveRatingPages(asOf, undefined, pages);
  assert.deepEqual(
    saved,
    history.filter(page => page.ratings)
  );
  assert.deepEqual(resolveRatingPages(asOf, '2022-05', saved), history);
  assert.deepEqual(
    history.map(page => page.before),
    ['2025-01', '2024-02', '2023-02']
  );
  assert.deepEqual(history[0].ratings.chess_blitz, [second]);
  assert.deepEqual(history[1].ratings.chess_blitz, [first]);
  assert.equal(history[2].ratings, undefined);
  assert.equal(pages[0].ratings.chess_blitz.length, 2);
});

test('a failed bulk cache read still returns recent stats and requests missing pages individually', async t => {
  t.mock.method(console, 'error', () => {});
  const summary = calculateRecent([], 'example', asOf);
  const handler = loadTs('src/pages/api/performance.ts', {
    '@/server/cache/performance': {
      getCachedPerformance: async () => summary,
      getCachedRatingPages: async () => {
        throw new Error('unavailable');
      }
    },
    '@/server/cache/isCacheFresh': () => true
  }).default;
  const response = responseRecorder();
  await handler(
    { method: 'GET', query: { username: 'example', since: '2023-01' } },
    response
  );
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, {
    ...summary,
    history: [{ before: '2025-01' }, { before: '2024-01' }]
  });
  assert.equal(response.headers['Cache-Control'], 'no-store');
  const preload = responseRecorder();
  await handler(
    { method: 'GET', query: { username: 'example', saved: '1' } },
    preload
  );
  assert.deepEqual(preload.body, { ...summary, saved: [] });
  assert.equal(preload.headers['Cache-Control'], 'no-store');
});

test('a saved year bridges the next monthly cutoff without refetching archives', () => {
  const { archiveRecentYear, default: resolveRatingPages } = loadTs(
    'src/domain/ratingPages.ts'
  );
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
  assert.equal(archive.before, '2026-01');
  assert.deepEqual(archive.ratings.chess_rapid, [
    last,
    january.ratings.chess_rapid[2]
  ]);
  assert.equal(january.ratings.chess_rapid.length, 4);
  const previous = {
    before: '2025-01',
    ratings: calculateRecent([], 'example', asOf).ratings
  };
  const february = calculateRecent([], 'example', Date.UTC(2026, 1, 5) / 1000);
  const cached = [previous, archive];
  assert.equal(archiveRecentYear(february, cached), undefined);
  const history = resolveRatingPages(february.timestamp, '2024-01', cached);
  assert.deepEqual(history[0].ratings.chess_rapid, [last]);
  assert.deepEqual(history[1], previous);
  assert.equal(history.length, 2);

  const shortYear = calculateRecent(
    [],
    'example',
    Date.UTC(2025, 0, 31) / 1000
  );
  assert.equal(archiveRecentYear(shortYear, []), undefined);
});

test('all-time charts render cached ratings oldest first and keep shorter windows independent', () => {
  const { createElement } = require('react');
  const RatingChart = loadTs(
    'src/features/overview/components/RatingChart.tsx'
  ).default;
  const summary = calculateRecent([], 'example', asOf);
  const page = (before, daysAgo, rating) => ({
    before,
    ratings: {
      ...summary.ratings,
      chess_rapid: [{ time: game(daysAgo).end_time, rating }]
    }
  });
  const history = [page('2025-01', 400, 1200), page('2024-01', 800, 1000)];
  const render = period =>
    renderToStaticMarkup(
      createElement(RatingChart, {
        currentRating: 1300,
        profile: { username: 'example' },
        mode: 'chess_rapid',
        period,
        recent: { ...summary, history }
      })
    );
  assert.match(render('all'), /1,000 → 1,300/);
  assert.match(render('7'), /1,300 → 1,300/);
  assert.match(render('all'), /\+300 Points/);
  assert.equal(history[0].before, '2025-01');
});

test('receiving the profile leaves an in-flight performance request alone', t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', (url, { signal }) => {
    requests.push({ url, signal });

    return new Promise(() => {});
  });
  let previous;
  let cleanup;
  const render = loadTs('src/features/overview/hooks/useRecentPerformance.ts', {
    react: {
      useState: initial => [initial, () => {}],
      useMemo: create => create(),
      useEffect(effect, deps) {
        if (previous && deps.every((value, i) => Object.is(value, previous[i])))
          return;

        cleanup?.();
        cleanup = effect();
        previous = deps;
      }
    }
  }).default;
  render({ username: 'example' }, false);
  render({ username: 'example', joined: Date.UTC(2023, 5, 1) / 1000 }, true);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].signal.aborted, false);
  cleanup();
});

test('profile preloading and retries share saved pages across mode changes', async t => {
  const summary = calculateRecent([], 'example', asOf);
  const profile = { username: 'Example' };
  const requests = [];
  t.mock.method(console, 'error', () => {});
  t.mock.method(globalThis, 'fetch', async url => {
    requests.push(url);

    if (requests.length === 2) return Response.json({ chess_rapid: [] });

    return {
      ok: true,
      json: async () =>
        requests.length === 1
          ? {
              ...summary,
              saved: [{ before: '2024-01', ratings: summary.ratings }]
            }
          : summary.ratings
    };
  });

  const state = [];
  let memo;
  let index;
  const renderPerformanceHook = loadTs(
    'src/features/overview/hooks/useRecentPerformance.ts',
    {
      react: {
        useMemo(create, deps) {
          if (!memo || deps.some((dep, i) => dep !== memo.deps[i])) {
            memo = { deps, value: create() };
          }

          return memo.value;
        },
        useState(initial) {
          const slot = index++;
          state[slot] ??= initial;

          return [
            state[slot],
            value => {
              state[slot] = value;
            }
          ];
        },
        useEffect(effect) {
          effect();
        }
      }
    }
  ).default;

  const render = async showAllTime => {
    index = 0;
    const result = renderPerformanceHook(profile, showAllTime);
    await new Promise(resolve => setImmediate(resolve));

    return result;
  };

  await render(false);
  assert.deepEqual((await render(true)).data.history, []);
  profile.joined = Date.UTC(2023, 5, 1) / 1000;
  assert.deepEqual(
    (await render(false)).data.history.map(page => page.before),
    ['2025-01', '2024-01']
  );
  assert.deepEqual(requests, ['/api/performance?username=example&saved=1&v=3']);
  assert.equal((await render(true)).loadingOlder, true);
  const failed = await render(true);
  assert.equal(failed.error, true);
  failed.retry();
  await render(true);
  const ready = await render(true);
  assert.equal(ready.loadingOlder, false);
  assert.ok(ready.data.history.every(page => page.ratings));
  await render(false);
  assert.equal((await render(true)).data, ready.data);
  assert.deepEqual(
    requests.slice(1),
    Array(2).fill('/api/performance?username=example&before=2025-01&v=2')
  );

  // Account age alone doesn't imply older games. An established account
  // that started playing this year needs no historical chart requests.
  state.length = 0;
  globalThis.fetch.mock.mockImplementation(async url => {
    requests.push(url);

    return Response.json({ ...summary, saved: [], hasOlderArchives: false });
  });
  await render(true);
  const recentOnly = await render(true);
  assert.deepEqual(recentOnly.data.history, []);
  assert.equal(recentOnly.loadingOlder, false);
  assert.deepEqual(requests.slice(3), [
    '/api/performance?username=example&saved=1&v=3'
  ]);
});

test('history, performance and streaks recover verified games from a listed 404', async t => {
  const previousNow = Settings.now;
  Settings.now = () => asOf * 1000;
  t.after(() => {
    Settings.now = previousNow;
  });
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
  const mocks = {
    '@/server/chesscom/fetchWithRetry': async path => {
      if (path === url)
        return Response.json({ message: 'Internal error' }, { status: 404 });

      if (path.endsWith('/archives')) return Response.json({ archives: [url] });

      if (path === url + '/pgn') return new Response(pgn);

      if (path.endsWith('/opponent/games/2025/12')) {
        requests++;

        return Response.json({ games });
      }

      return Response.json({ games: [] });
    }
  };
  const history = loadTs(
    'src/server/services/history.ts',
    mocks
  ).fetchGameArchive;
  const recent = loadTs('src/server/chesscom/performance.ts', mocks).default;
  const recover = username => recent(username, undefined, true);
  const load = () => history('EXAMPLE', '2025-12');
  await assert.rejects(recent('example'), /Monthly archive unavailable/);
  assert.equal(requests, 0);

  for (const fn of [load, recover]) {
    await assert.rejects(fn('example'), /PGN recovery failed/);
  }

  games = [win, unrated];
  assert.equal((await load()).games.length, 1);
  const result = await recover('example');
  assert.equal(result.periods['90'].chess_rapid.record.win, 1);
  assert.deepEqual(result.winStreaks.chess_rapid, {
    current: 1,
    since: win.end_time
  });
  assert.equal(requests, 4);
});

test('Overview skips Puzzles, retries a gateway failure once, and reuses the verified result', async t => {
  t.mock.method(console, 'error', () => {});
  const summary = calculateRecent([game(1)], 'example', asOf);
  const calls = [];
  const fetch = t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);

    return calls.length === 1
      ? new Response(null, { status: 504 })
      : Response.json(summary);
  });
  const state = [];
  let slot;
  const renderHook = loadTs(
    'src/features/overview/hooks/useRecentPerformance.ts',
    {
      react: {
        useMemo: create => create(),
        useState(value) {
          const i = slot++;

          if (!(i in state)) state[i] = value;

          return [
            state[i],
            next => {
              state[i] = next;
            }
          ];
        },
        useEffect(effect) {
          effect();
        }
      }
    }
  ).default;

  const render = async enabled => {
    slot = 0;
    const result = renderHook({ username: 'example' }, false, enabled);
    await new Promise(resolve => setImmediate(resolve));

    return result;
  };

  await render(false);
  assert.equal(calls.length, 0);
  await render(true);
  await render(false);
  assert.equal((await render(true)).data.winStreaks.chess_rapid.current, 1);
  assert.deepEqual(calls, [
    '/api/performance?username=example&saved=1&v=3',
    '/api/performance?username=example&saved=1&v=3&recover=1'
  ]);

  for (const [status, expected] of [
    [429, 1],
    [404, 1],
    [502, 2],
    [503, 2]
  ]) {
    state.length = 0;
    fetch.mock.resetCalls();
    fetch.mock.mockImplementation(async () => new Response(null, { status }));
    await render(true);
    const failed = await render(true);
    assert.equal(failed.error, true);
    assert.equal(failed.data, undefined);
    assert.equal(fetch.mock.callCount(), expected);
  }
});
