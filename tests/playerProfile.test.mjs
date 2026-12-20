import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTs } from './helpers.mjs';

const now = 1_700_000_000;

function profile(username, rating = 1500) {
  return {
    profile: {
      username,
      url: `https://www.chess.com/member/${username.toLowerCase()}`
    },
    stats: {
      chess_rapid: {
        last: { rating },
        record: { win: 1, loss: 0, draw: 0 }
      },
      calculatedStats: {
        bestRating: null,
        records: { wins: 1, losses: 0, draws: 0 }
      }
    },
    timestamp: now
  };
}

function tick() {
  return new Promise(resolve => setImmediate(resolve));
}

// Each id is one mounted hook. Re-rendering it replays state and only
// re-runs the effect when its dependencies change.
function mount(load) {
  const contexts = new Map();
  let current;
  const react = {
    useState(initial) {
      const ctx = current;
      const index = ctx.cursor++;

      if (!(index in ctx.slots))
        ctx.slots[index] = typeof initial === 'function' ? initial() : initial;

      return [
        ctx.slots[index],
        value => {
          ctx.slots[index] =
            typeof value === 'function' ? value(ctx.slots[index]) : value;
        }
      ];
    },
    useEffect(fn, next) {
      const ctx = current;
      const previous = ctx.deps;

      if (
        previous &&
        next &&
        previous.length === next.length &&
        previous.every((item, index) => Object.is(item, next[index]))
      )
        return;

      ctx.cleanup?.();
      ctx.deps = next;
      ctx.cleanup = fn();
    }
  };
  const hook = load(react);

  function render(id, ...args) {
    if (!contexts.has(id))
      contexts.set(id, {
        slots: [],
        cursor: 0,
        deps: undefined,
        cleanup: undefined
      });

    current = contexts.get(id);
    current.cursor = 0;

    return hook(...args);
  }

  return {
    render,
    cleanup() {
      for (const ctx of contexts.values()) ctx.cleanup?.();
    }
  };
}

function defer() {
  const { promise, resolve } = Promise.withResolvers();

  return { promise, resolve };
}

test('rapid player changes cancel the previous profile and keep only the latest', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', (url, init) => {
    const pending = defer();
    requests.push({
      username: new URL(url, 'https://example.org').searchParams.get(
        'username'
      ),
      signal: init?.signal,
      resolve: pending.resolve
    });

    return pending.promise;
  });
  const mounted = mount(
    react => loadTs('src/hooks/usePlayerProfile.ts', { react }).default
  );
  t.after(() => mounted.cleanup());
  const render = username => mounted.render('overview', username);

  assert.equal(render('').status, 'idle');
  assert.equal(requests.length, 0);

  assert.equal(render('alpha').status, 'loading');
  assert.equal(requests[0].username, 'alpha');
  assert.equal(requests[0].signal.aborted, false);

  assert.equal(render('beta').status, 'loading');
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(requests[1].username, 'beta');

  requests[0].resolve(Response.json(profile('Alpha', 1100)));
  await tick();
  assert.equal(render('beta').status, 'loading');

  render('gamma');
  assert.equal(requests[1].signal.aborted, true);
  requests[1].resolve(Response.json(profile('Beta', 1200)));
  requests[2].resolve(Response.json(profile('Gamma', 1300)));
  await tick();
  const current = render('gamma');
  assert.equal(current.status, 'success');
  assert.equal(current.player.profile.username, 'Gamma');
  assert.equal(current.attempt, 0);
  assert.equal(requests.length, 3);

  render('');
  assert.equal(render('').status, 'idle');
});

test('a failed profile shows the server message and retry replaces it', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', () => {
    const pending = defer();
    requests.push(pending);

    return pending.promise;
  });
  const mounted = mount(
    react => loadTs('src/hooks/usePlayerProfile.ts', { react }).default
  );
  t.after(() => mounted.cleanup());
  const render = () => mounted.render('overview', 'missing');

  render();
  requests[0].resolve(
    Response.json(
      { code: 'NOT_FOUND', message: 'Player not found' },
      { status: 404 }
    )
  );
  await tick();
  const failed = render();
  assert.equal(failed.status, 'error');
  assert.equal(failed.message, 'Player not found');

  failed.retry();
  const retrying = render();
  assert.equal(retrying.status, 'loading');
  assert.equal(retrying.attempt, 1);
  assert.equal(requests.length, 2);
  requests[1].resolve(Response.json(profile('Missing', 1400)));
  await tick();
  const loaded = render();
  assert.equal(loaded.status, 'success');
  assert.equal(loaded.player.profile.username, 'Missing');
});

test('Compare reuses one lookup and drops a profile after the player changes', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', (url, init) => {
    const pending = defer();
    requests.push({
      username: new URL(url, 'https://example.org').searchParams.get(
        'username'
      ),
      signal: init?.signal,
      resolve: pending.resolve
    });

    return pending.promise;
  });
  let createProfileLoader;
  const mounted = mount(react => {
    const compare = loadTs('src/features/compare/hooks/useCompareProfile.ts', {
      react
    });
    createProfileLoader = compare.createProfileLoader;

    return compare.default;
  });
  t.after(() => mounted.cleanup());
  const lookup = createProfileLoader();
  const render = (id, username) =>
    mounted.render(id, username, 'chess_rapid', lookup);

  const first = render('first', 'example');
  const second = render('second', 'example');
  assert.equal(first.loading, true);
  assert.equal(second.loading, true);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].username, 'example');
  assert.equal(requests[0].signal, undefined);

  requests[0].resolve(Response.json(profile('Example', 1600)));
  await tick();
  const loaded = render('first', 'example');
  assert.equal(loaded.loading, false);
  assert.equal(loaded.error, false);
  assert.equal(loaded.name, 'Example');
  assert.equal(loaded.rating, 1600);
  assert.equal(render('second', 'example').rating, 1600);
  assert.equal(requests.length, 1);

  const switched = render('first', 'other');
  assert.equal(switched.loading, true);
  assert.equal(switched.name, 'other');
  assert.equal(switched.rating, undefined);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].signal, undefined);
  requests[1].resolve(Response.json(profile('Other', 1510)));
  await tick();
  const other = render('first', 'other');
  assert.equal(other.name, 'Other');
  assert.equal(other.rating, 1510);
  assert.equal(render('second', 'example').name, 'Example');
});

test('a retried Compare lookup is shared with the other player', async t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', () => {
    const pending = defer();
    requests.push(pending);

    return pending.promise;
  });
  let createProfileLoader;
  const mounted = mount(react => {
    const compare = loadTs('src/features/compare/hooks/useCompareProfile.ts', {
      react
    });
    createProfileLoader = compare.createProfileLoader;

    return compare.default;
  });
  t.after(() => mounted.cleanup());
  const lookup = createProfileLoader();
  const render = (id, username = 'example') =>
    mounted.render(id, username, 'chess_rapid', lookup);

  render('first');
  render('second');
  requests[0].resolve(
    Response.json({ message: 'Unavailable' }, { status: 503 })
  );
  await tick();
  assert.equal(render('first').error, true);
  assert.equal(render('second').error, true);

  render('first').retry();
  assert.equal(render('first').loading, true);
  assert.equal(requests.length, 2);
  requests[1].resolve(Response.json(profile('Example', 1600)));
  await tick();
  assert.equal(render('first').rating, 1600);

  render('second').retry();
  render('second');
  await tick();
  assert.equal(render('second').rating, 1600);
  assert.equal(requests.length, 2);
});
