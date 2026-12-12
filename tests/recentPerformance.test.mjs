import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const { Settings } = require('luxon');
const { renderToStaticMarkup } = require('react-dom/server');

// Compile the existing TypeScript without adding a test runner dependency.
function loadTs(relativePath, overrides = {}) {
  const filename = path.resolve(root, relativePath);
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX
    }
  }).outputText;
  const exports = {};
  const localRequire = (specifier) => {
    if (Object.hasOwn(overrides, specifier)) return overrides[specifier];
    if (specifier.startsWith('.') || specifier.startsWith('@/')) {
      const target = specifier.startsWith('@/')
        ? path.join(root, 'src', specifier.slice(2))
        : path.resolve(path.dirname(filename), specifier);
      return loadTs(fs.existsSync(`${target}.ts`) ? `${target}.ts` : `${target}.tsx`, overrides);
    }
    return require(specifier);
  };
  new Function('exports', 'require', output)(exports, localRequire);
  return exports;
}

const calculateRecent = loadTs(
  'src/utils/calculateRecentPerformance.ts'
).default;
const { calculatePerformance } = loadTs('src/utils/calculateStats.ts');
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
    game(7), game(30), game(90), game(90 + 1 / 86400),
    game(365), game(365 + 1 / 86400), game(-1)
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
    [...draws, ...losses].map((result) => game(1, result)),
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

test('archive fetches are serial, cover the year boundary, and accept empty months', async () => {
  const previousNow = Settings.now;
  Settings.now = () => asOf * 1000;
  const calls = [];
  let inFlight = false;
  const fetchArchive = async (url) => {
    assert.equal(inFlight, false);
    inFlight = true;
    calls.push(url);
    await Promise.resolve();
    inFlight = false;
    return calls.length === 2
      ? { status: 404, ok: false }
      : {
          status: 200,
          ok: true,
          json: async () => ({
            games: calls.length === 1 ? [game(1)] : calls.length === 13 ? [game(365)] : []
          })
        };
  };
  try {
    const getRecent = loadTs('src/utils/getRecentPerformance.ts', {
      './fetchWithRetry': fetchArchive
    }).default;
    const result = await getRecent('example');
    assert.deepEqual(
      calls.map((url) => url.slice(-7)),
      [
        '2026/01', '2025/12', '2025/11', '2025/10', '2025/09',
        '2025/08', '2025/07', '2025/06', '2025/05', '2025/04',
        '2025/03', '2025/02', '2025/01'
      ]
    );
    assert.equal(calculatePerformance(result.periods['90']).wins, 1);
    assert.equal(calculatePerformance(result.periods['365']).wins, 2);
    assert.equal(result.timestamp, asOf);
  } finally {
    Settings.now = previousNow;
  }
});

test('failed or malformed archives reject the entire summary', async () => {
  for (const response of [
    { status: 429, ok: false },
    { status: 200, ok: true, json: async () => ({}) }
  ]) {
    const getRecent = loadTs('src/utils/getRecentPerformance.ts', {
      './fetchWithRetry': async () => response
    }).default;
    await assert.rejects(() => getRecent('example'));
  }
});

function responseRecorder() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
    }
  };
}

test('performance API uses a fresh cache and validates requests before fetching', async () => {
  const cached = calculateRecent([], 'example', asOf);
  let fetched = false;
  const handler = loadTs('src/pages/api/performance.ts', {
    '@/middlewares/authMiddleware': (handler) => handler,
    '@/firebase-admin': { getCachedPerformance: async () => cached },
    '@/utils/withinTimeFrame': () => true,
    '@/utils/getRecentPerformance': async () => {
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
    '@/middlewares/authMiddleware': (handler) => handler,
    '@/firebase-admin': {
      getCachedPerformance: async () => ({ timestamp: 1 }),
      cachePerformance: async (username, data) => {
        saved = { username, data };
      }
    },
    '@/utils/withinTimeFrame': () => false,
    '@/utils/getRecentPerformance': async () => performance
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
    '@/middlewares/authMiddleware': (handler) => handler,
    '@/firebase-admin': {
      getCachedPerformance: async () => cached,
      cachePerformance: async (_username, data) => { saved = data; }
    },
    '@/utils/withinTimeFrame': () => true,
    '@/utils/getRecentPerformance': async () => performance
  }).default;
  const response = responseRecorder();
  await handler({ method: 'GET', query: { username: 'example' } }, response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, performance);
  assert.deepEqual(saved, performance);
});

test('performance API returns 502 without caching a failed archive lookup', async (t) => {
  t.mock.method(console, 'error', () => {});
  let saved = false;
  const handler = loadTs('src/pages/api/performance.ts', {
    '@/middlewares/authMiddleware': (handler) => handler,
    '@/firebase-admin': {
      getCachedPerformance: async () => null,
      cachePerformance: async () => { saved = true; }
    },
    '@/utils/getRecentPerformance': async () => { throw new Error('Upstream unavailable'); }
  }).default;
  const response = responseRecorder();
  await handler({ method: 'GET', query: { username: 'example' } }, response);
  assert.equal(response.statusCode, 502);
  assert.equal(saved, false);
});

test('cache outages do not prevent fresh performance from being returned', async (t) => {
  t.mock.method(console, 'error', () => {});
  const performance = calculateRecent([], 'example', asOf);
  const handler = loadTs('src/pages/api/performance.ts', {
    '@/middlewares/authMiddleware': (handler) => handler,
    '@/firebase-admin': {
      getCachedPerformance: async () => { throw new Error('Cache read unavailable'); },
      cachePerformance: async () => { throw new Error('Cache write unavailable'); }
    },
    '@/utils/getRecentPerformance': async () => performance
  }).default;
  const response = responseRecorder();
  await handler({ method: 'GET', query: { username: 'example' } }, response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, performance);
});

test('win streaks count each mode independently within the last 90 days', async (t) => {
  const previousNow = Settings.now;
  Settings.now = () => asOf * 1000;
  t.after(() => { Settings.now = previousNow; });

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
  const calls = [];
  const getWinStreaks = loadTs('src/utils/getWinStreaks.ts', {
    './fetchWithRetry': async (url) => {
      const month = url.slice(-7);
      calls.push(month);
      return months[month]
        ? { ok: true, json: async () => ({ games: months[month] }) }
        : { ok: false, status: 404 };
    }
  }).default;

  assert.deepEqual(await getWinStreaks('EXAMPLE'), {
    chess_rapid: { current: 2, since: game(90).end_time },
    chess_blitz: { current: 0, since: null },
    chess_bullet: { current: 0, since: null }
  });
  assert.deepEqual(calls, ['2026/01', '2025/12', '2025/11', '2025/10']);
});

test('win streaks fetch every archive month that overlaps the 90-day window', async (t) => {
  const previousNow = Settings.now;
  Settings.now = () => Date.UTC(2025, 4, 1, 12);
  t.after(() => { Settings.now = previousNow; });
  const cutoff = Date.UTC(2025, 0, 31, 12) / 1000;
  const calls = [];
  const getWinStreaks = loadTs('src/utils/getWinStreaks.ts', {
    './fetchWithRetry': async (url) => {
      const month = url.slice(-7);
      calls.push(month);
      return {
        ok: true,
        json: async () => ({
          games: month === '2025/01' ? [game(0, 'win', { end_time: cutoff })] : []
        })
      };
    }
  }).default;
  const streaks = await getWinStreaks('example');
  assert.deepEqual(streaks.chess_rapid, { current: 1, since: cutoff });
  assert.deepEqual(calls, ['2025/05', '2025/04', '2025/03', '2025/02', '2025/01']);
});

test('win streak scanning stops when all three modes reach a non-win', async (t) => {
  const previousNow = Settings.now;
  Settings.now = () => asOf * 1000;
  t.after(() => { Settings.now = previousNow; });
  let calls = 0;
  const getWinStreaks = loadTs('src/utils/getWinStreaks.ts', {
    './fetchWithRetry': async () => {
      calls++;
      return { ok: true, json: async () => ({ games: [
        game(1, 'win', { time_class: 'blitz' }),
        game(2, 'resigned', { time_class: 'blitz' }),
        game(3, 'agreed', { time_class: 'bullet' }),
        game(4, 'resigned'),
        game(5, 'win', { time_class: 'blitz' })
      ] }) };
    }
  }).default;

  const streaks = await getWinStreaks('example');
  assert.deepEqual(streaks.chess_blitz, { current: 1, since: game(1).end_time });
  assert.equal(calls, 1);
});

test('profile API refreshes a legacy cache and reuses per-mode streaks', async () => {
  let cached = { timestamp: asOf, data: { winStreak: { current: 7, since: asOf } } };
  let streakLookups = 0;
  const winStreaks = {
    chess_rapid: { current: 2, since: asOf },
    chess_blitz: { current: 1, since: asOf },
    chess_bullet: { current: 0, since: null }
  };
  const handler = loadTs('src/pages/api/profile.ts', {
    '@/middlewares/authMiddleware': (handler) => handler,
    '@/firebase-admin': {
      getPlayer: async () => cached,
      updatePlayer: async (_username, document) => { cached = document; }
    },
    '@/utils/withinTimeFrame': () => true,
    '@/utils/fetchWithRetry': async () => ({ ok: true, json: async () => ({}) }),
    '@/utils/getWinStreaks': async () => {
      streakLookups++;
      return winStreaks;
    }
  }).default;

  for (let request = 0; request < 2; request++) {
    const response = responseRecorder();
    await handler({ query: { username: 'EXAMPLE' } }, response);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body.winStreaks, winStreaks);
    assert.deepEqual(cached.data, response.body);
  }
  assert.equal(streakLookups, 1);

  for (const oldCacheField of ['winStreakDays', 'winStreakRatedOnly']) {
    delete cached[oldCacheField];
    const response = responseRecorder();
    await handler({ query: { username: 'example' } }, response);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body.winStreaks, winStreaks);
    assert.equal(cached.winStreakDays, 90);
    assert.equal(cached.winStreakRatedOnly, true);
  }
  assert.equal(streakLookups, 3);
});

test('profile API keeps the profile available when streak archives fail', async (t) => {
  t.mock.method(console, 'error', () => {});
  const handler = loadTs('src/pages/api/profile.ts', {
    '@/middlewares/authMiddleware': (handler) => handler,
    '@/firebase-admin': {
      getPlayer: async () => null,
      createPlayer: async () => assert.fail('Cached an incomplete profile')
    },
    '@/utils/fetchWithRetry': async () => ({ ok: true, json: async () => ({}) }),
    '@/utils/getWinStreaks': async () => { throw new Error('Archive unavailable'); }
  }).default;
  const response = responseRecorder();
  await handler({ query: { username: 'example' } }, response);
  assert.equal(response.statusCode, 200);
  assert.equal(response.body.winStreaks, null);
});

test('mode selection updates the streak card and its details independently of the period', () => {
  const state = [];
  let stateIndex = 0;
  const ProfileCard = loadTs('src/components/ProfileCard.tsx', {
    react: {
      ...require('react'),
      useState(initial) {
        const index = stateIndex++;
        state[index] ??= initial;
        return [state[index], (value) => { state[index] = value; }];
      }
    },
    'next/image': () => null,
    '../../public/defaultImage.jpg': '',
    './CopyProfileLinkButton': () => null,
    '@/hooks/useRecentPerformance': () => ({
      data: { periods: { 7: { chess_rapid: { record: { win: 6, draw: 1, loss: 1 } } } } }
    })
  }).default;
  const winStreaks = {
    chess_rapid: { current: 3, since: asOf },
    chess_blitz: { current: 1, since: asOf + 86400 },
    chess_bullet: { current: 0, since: null }
  };
  const renderCard = () => {
    stateIndex = 0;
    return ProfileCard({
      profile: { username: 'example' },
      stats: { chess_rapid: { last: { rating: 1800 }, record: { win: 33, draw: 5, loss: 2 } } },
      winStreaks
    });
  };
  const find = (node, matches) => {
    if (Array.isArray(node)) return node.map((child) => find(child, matches)).find(Boolean);
    if (!node?.props) return undefined;
    return matches(node) ? node : find(node.props.children, matches);
  };
  const select = mode => {
    const filter = find(renderCard(), node => node.props['aria-label'] === 'Game mode');
    filter.props.onValueChange(mode);
  };
  const metric = label => find(renderCard(), node => node.props.label === label);

  assert.equal(metric('Win streak'), undefined);
  assert.equal(metric('Rating'), undefined);
  assert.equal(metric('Games').props.value, '40');
  for (const [mode, count, key] of [
    ['Rapid', 3, 'chess_rapid'],
    ['Blitz', 1, 'chess_blitz'],
    ['Bullet', 0, 'chess_bullet']
  ]) {
    select(key);
    const streak = metric('Win streak');
    assert.equal(streak.props.value, String(count));
    assert.equal(streak.props.filled, count >= 3);
    const content = streak.props.children;
    assert.deepEqual(content.props.data, { ...winStreaks[key], mode: key });
    const details = renderToStaticMarkup(content);
    assert.match(details, new RegExp(`Consecutive rated ${mode} wins in the last 90 days`));
    assert.equal(details.includes('Since:'), count > 0);
  }
  select('chess_rapid');
  const period = find(renderCard(), node => node.props['aria-label'] === 'Time period');
  period.props.onChange({ target: { value: '7' } });
  assert.equal(metric('Games').props.value, '8');
  assert.equal(metric('Win rate').props.value, '75.0%');
  assert.equal(metric('Win streak').props.value, '3');
  assert.equal(metric('Rating').props.value, '1,800');
  select('all');
  assert.equal(metric('Win streak'), undefined);
  assert.equal(metric('Rating'), undefined);
});

test('detail tables show only supported modes with a value for the selected metric', () => {
  const StatTable = loadTs('src/components/StatTable.tsx').default;
  const data = {
    chess_rapid: { last: { rating: 1500 }, record: { win: 12, draw: 0, loss: 3 } },
    chess_blitz: { last: { rating: 1400 }, record: { win: 0, draw: 2, loss: 4 } },
    chess_daily: { last: { rating: 999 }, record: { win: 9, draw: 9, loss: 9 } }
  };
  const cells = (metric) => {
    const html = renderToStaticMarkup(StatTable({ metric, data }));
    return Array.from(html.matchAll(/<td[^>]*>([^<]*)<\/td>/g), match => match[1]);
  };
  assert.deepEqual(cells('rating'), ['Rapid', '1500', 'Blitz', '1400']);
  assert.deepEqual(cells('win'), ['Rapid', '12']);
  assert.deepEqual(cells('draw'), ['Blitz', '2']);
  assert.deepEqual(cells('loss'), ['Rapid', '3', 'Blitz', '4']);
  assert.match(renderToStaticMarkup(StatTable({ metric: 'draw', data: {} })), /Draw\? Never/);
});

test('performance shows proportional outcomes and avoids percentages for empty records', () => {
  const Performance = loadTs('src/components/Performance.tsx').default;
  const render = records => renderToStaticMarkup(
    Performance({ records, summary: calculatePerformance(records) })
  );
  const html = render({ chess_blitz: { record: { win: 5, draw: 1, loss: 2 } } });
  for (const [count, percent] of [[5, '62.5%'], [1, '12.5%'], [2, '25.0%']]) {
    assert.ok(html.includes(`flex:${count}`));
    assert.ok(html.includes(percent));
  }
  const winsOnly = render({ chess_bullet: { record: { win: 1000, draw: 0, loss: 0 } } });
  assert.match(winsOnly, /1,000/);
  assert.match(winsOnly, /100\.0%/);
  assert.match(render({}), /No games/);
  assert.doesNotMatch(render({}), /%|NaN/);
});
