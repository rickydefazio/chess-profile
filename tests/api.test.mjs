import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTs, responseRecorder } from './helpers.mjs';

const profile = {
  username: 'Example',
  url: 'https://www.chess.com/member/example'
};

function route(name, overrides = {}) {
  const handler = loadTs(`src/pages/api/${name}.ts`, {
    '@/server/cache/profiles': {},
    '@/server/cache/performance': {},
    ...overrides
  }).default;

  return async (query = { username: 'Example' }, method = 'GET') => {
    const res = responseRecorder();
    await handler({ method, query }, res);

    return res;
  };
}

function expectError(res, status, code) {
  assert.equal(res.statusCode, status);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.deepEqual(Object.keys(res.body).sort(), ['code', 'message']);
  assert.equal(res.body.code, code);
  assert.equal(typeof res.body.message, 'string');
  assert.ok(res.body.message.length);
}

test('every route rejects invalid methods and usernames before loading any data', async t => {
  const load = t.mock.fn(async () => null);

  for (const name of ['profile', 'performance', 'history']) {
    const request = route(name, {
      '@/server/cache/profiles': { getPlayer: load },
      '@/server/cache/performance': { getCachedPerformance: load },
      '@/server/services/history': { fetchGameArchive: load },
      '@/server/chesscom/fetchWithRetry': load,
      '@/server/chesscom/performance': load
    });
    const post = await request({ username: 'Example' }, 'POST');
    expectError(post, 405, 'METHOD_NOT_ALLOWED');
    assert.equal(post.headers.Allow, 'GET');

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

  assert.equal(load.mock.callCount(), 0);
});

function profileRoute(
  firebase,
  fetch = async url => Response.json(url.endsWith('/stats') ? {} : profile)
) {
  return route('profile', {
    '@/server/cache/profiles': firebase,
    '@/server/chesscom/fetchWithRetry': fetch
  });
}

test('profile cache outages still serve fresh data and normalized cache keys', async t => {
  t.mock.method(console, 'error', () => {});

  for (const failure of ['read', 'write']) {
    const getPlayer = t.mock.fn(async () => {
      if (failure === 'read') throw new Error('offline');

      return null;
    });
    const cachePlayer = t.mock.fn(async () => {
      if (failure === 'write') throw new Error('offline');
    });
    const res = await profileRoute({ getPlayer, cachePlayer })({
      username: ' EXAMPLE '
    });
    assert.equal(res.statusCode, 200);
    assert.equal(getPlayer.mock.calls[0].arguments[0], 'example');
    assert.equal(cachePlayer.mock.calls[0].arguments[0].username, 'example');
    assert.deepEqual(res.body.profile, profile);
    assert.equal('winStreaks' in res.body, false);
  }
});

test('invalid or stale profile documents are replaced, valid documents are reused', async t => {
  const now = Date.UTC(2026, 0, 1);
  t.mock.timers.enable({ apis: ['Date'], now });
  let saved;
  const cachePlayer = t.mock.fn(async document => {
    saved = document;
  });
  const request = profileRoute({ getPlayer: async () => saved, cachePlayer });
  const first = await request();
  assert.deepEqual((await request()).body, first.body);
  assert.equal(cachePlayer.mock.callCount(), 1);
  saved.timestamp = saved.data.timestamp = now / 1000 + 60;
  await request();
  saved.data.stats.chess_blitz = { last: {} };
  await request();
  saved.data.stats.calculatedStats = {};
  await request();
  t.mock.timers.tick(3600000);
  await request();
  assert.equal(cachePlayer.mock.callCount(), 5);
});

test('profile failures use public error codes and never write the cache', async t => {
  t.mock.method(console, 'error', () => {});
  const cachePlayer = t.mock.fn();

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
      url =>
        Response.json(url.endsWith('/stats') ? { chess_rapid: {} } : profile),
      502,
      'UPSTREAM_ERROR'
    ]
  ]) {
    const request = profileRoute(
      { getPlayer: async () => null, cachePlayer },
      async url => reply(url)
    );
    const res = await request();
    expectError(res, status, code);
    assert.doesNotMatch(res.body.message, /private details/);
  }

  assert.equal(cachePlayer.mock.callCount(), 0);
});

test('archive rate limits, missing players and recovery timeouts retain their status', async t => {
  const cachePerformance = t.mock.fn();

  for (const name of ['history', 'performance']) {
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
    ]) {
      const request = route(name, {
        '@/server/cache/performance': {
          getCachedPerformance: async () => null,
          cachePerformance
        },
        '@/server/chesscom/fetchWithRetry': async () => reply()
      });
      expectError(
        await request({ username: 'test', month: '2025-01' }),
        status,
        code
      );
    }
  }

  assert.equal(cachePerformance.mock.callCount(), 0);
});

test('API clients show safe error messages for profile and history requests', async t => {
  const { fetchArchive, fetchProfile, profileErrorMessage } = loadTs(
    'src/lib/api/playerRequests.ts'
  );
  const message = 'Please try again later.';
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ code: 'RATE_LIMITED', message }, { status: 429 })
  );
  await assert.rejects(
    fetchProfile('example'),
    error => profileErrorMessage(error) === message
  );
  assert.deepEqual(
    await fetchArchive('archive', new AbortController().signal),
    { error: message }
  );
  assert.doesNotMatch(
    profileErrorMessage(new Error('private details')),
    /private details/
  );
});

test('Firebase initialization failures do not prevent profile lookups', async t => {
  t.mock.method(console, 'error', () => {});
  const cert = t.mock.fn(() => {
    throw new Error('Missing credentials');
  });
  const firebase = loadTs('src/server/cache/profiles.ts', {
    'firebase-admin/app': { getApps: () => [], cert },
    'firebase-admin/firestore': {}
  });
  const request = profileRoute(firebase);
  assert.equal(cert.mock.callCount(), 0);
  expectError(await request({ username: '?bad' }), 400, 'INVALID_USERNAME');
  assert.equal(cert.mock.callCount(), 0);
  const res = await request();
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.profile, profile);
  assert.ok(cert.mock.callCount() > 0);
});

test('performance cache preserves Firestore paths, versions and saved rating pages', async () => {
  const { ARCHIVE_VERSION } = loadTs('src/lib/api/archivePolicy.ts');
  const ratings = { chess_rapid: [], chess_blitz: [], chess_bullet: [] };
  const documents = new Map();
  const db = path => ({
    collection: name => db(path + '/' + name),
    doc: name => db(path + '/' + name),
    set: async value => documents.set(path, value),
    get: async () => ({
      get: key => documents.get(path)?.[key],
      data: () => documents.get(path)
    }),
    where: (key, operator, value) => {
      assert.equal(path, '/performance/example/history');
      assert.deepEqual(
        [key, operator, value],
        ['archiveVersion', '==', ARCHIVE_VERSION]
      );

      return {
        select: field => {
          assert.equal(field, 'ratings');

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
  const cache = loadTs('src/server/cache/performance.ts', {
    'firebase-admin/app': { getApps: () => [{}] },
    'firebase-admin/firestore': { getFirestore: () => db('') }
  });

  for (const before of [undefined, '2024-01']) {
    const path = '/performance/example' + (before ? '/history/' + before : '');
    documents.set(path, { archiveVersion: 'old' });
    assert.equal(await cache.getCachedPerformance('example', before), null);
    await cache.cachePerformance('example', { ratings }, before);
    const stored = { ratings, archiveVersion: ARCHIVE_VERSION };
    assert.deepEqual(documents.get(path), stored);
    assert.deepEqual(
      await cache.getCachedPerformance('example', before),
      stored
    );
  }

  assert.deepEqual(await cache.getCachedRatingPages('example'), [
    { before: '2024-01', ratings }
  ]);
});

test('performance replaces invalid records and rating points, including historical pages', async t => {
  const calculate = loadTs('src/domain/performance.ts').default;
  const fresh = calculate([], 'example', Date.now() / 1000);
  const cachePerformance = t.mock.fn(async () => {});
  const broken = structuredClone(fresh);
  broken.periods['30'].chess_rapid.record.win = -1;
  const request = route('performance', {
    '@/server/cache/performance': {
      getCachedPerformance: async () => broken,
      cachePerformance
    },
    '@/server/chesscom/performance': async () => fresh
  });
  assert.deepEqual((await request()).body, fresh);
  broken.periods = fresh.periods;
  broken.ratings.chess_blitz.push({ rating: 'invalid' });
  const page = await request({ username: 'example', before: '2020-01' });
  assert.deepEqual(page.body, fresh.ratings);
  assert.equal(cachePerformance.mock.callCount(), 2);
});

test('a stalled Firestore read and write cannot hold the profile open', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'error', () => {});
  const stalled = () => new Promise(() => {});
  const db = {
    collection: () => db,
    doc: () => db,
    get: stalled,
    set: stalled
  };
  const firebase = loadTs('src/server/cache/profiles.ts', {
    'firebase-admin/app': { getApps: () => [{}] },
    'firebase-admin/firestore': { getFirestore: () => db }
  });
  const result = profileRoute(firebase)();
  t.mock.timers.tick(1500);
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(1500);
  assert.deepEqual((await result).body.profile, profile);
});

test('old rating pages remain usable while recent summaries require validated streaks', () => {
  const { validPerformance, validHistoricalPerformance } = loadTs(
    'src/lib/api/performanceData.ts'
  );
  const summary = loadTs('src/domain/performance.ts').default(
    [],
    'example',
    Date.now() / 1000
  );
  assert.equal(validPerformance(summary), true);
  summary.winStreaks.chess_rapid.current = -1;
  assert.equal(validPerformance(summary), false);
  delete summary.winStreaks;
  assert.equal(validPerformance(summary), false);
  assert.equal(validHistoricalPerformance(summary), true);
});
