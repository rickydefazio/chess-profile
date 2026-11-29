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

// Compile the existing TypeScript without adding a test runner dependency.
function loadTs(relativePath, overrides = {}) {
  const filename = path.resolve(root, relativePath);
  const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true }
  }).outputText;
  const exports = {};
  const localRequire = (specifier) => {
    if (Object.hasOwn(overrides, specifier)) return overrides[specifier];
    if (specifier.startsWith('.') || specifier.startsWith('@/')) {
      const target = specifier.startsWith('@/')
        ? path.join(root, 'src', specifier.slice(2))
        : path.resolve(path.dirname(filename), specifier);
      return loadTs(`${target}.ts`, overrides);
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
