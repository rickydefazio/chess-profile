import assert from 'node:assert/strict';
import { test } from 'node:test';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadTs } from './helpers.mjs';

function renderOverview(
  query,
  { isReady = true, server = false, effects } = {}
) {
  const Home = loadTs('src/pages/index.tsx', {
    'next/router': { useRouter: () => ({ query, isReady }) },
    './ProfileHeader': () => null,
    // Read the client snapshot without running effects or fetching a profile.
    react: server
      ? React
      : {
          ...React,
          useSyncExternalStore: (_, getSnapshot) => getSnapshot(),
          useEffect: effects ? effect => effects.push(effect) : React.useEffect
        }
  }).default;

  return renderToStaticMarkup(createElement(Home));
}

test('Overview keeps the landing page hidden until the router is ready', () => {
  const initial = renderOverview({}, { server: true });
  assert.match(initial, /aria-busy="true"/);
  assert.doesNotMatch(initial, /Explore any|role="search"/);
  assert.equal(renderOverview({}, { isReady: false }), initial);
});

test('a profile URL shows the Overview loading state before the fetch starts', () => {
  const html = renderOverview({ username: 'Example' });
  assert.match(html, /Player Overview/);
  assert.match(html, /value="example"/);
  assert.match(html, /aria-label="Loading profile"/);
  assert.match(
    html,
    /data-slot="skeleton".*Rating.*Win Streak.*Games.*Win Rate.*Rating History.*Performance/
  );
  assert.doesNotMatch(html, /Explore any|role="progressbar"/);
});

test('a ready route without a username shows the landing search', () => {
  const html = renderOverview({});
  assert.match(html, /Explore any/);
  assert.match(html, /role="search"/);
  assert.doesNotMatch(
    html,
    /Player Overview|Loading profile|data-slot="skeleton"/
  );
});

test('Overview starts both requests before either resolves and cancels them on unmount', t => {
  const requests = [];
  t.mock.method(globalThis, 'fetch', (url, { signal }) => {
    requests.push({ url, signal });

    return new Promise(() => {});
  });

  for (const [query, urls] of [
    [{}, []],
    [
      { username: 'Example', mode: 'puzzles' },
      ['/api/profile?username=example']
    ],
    [
      { username: 'Example' },
      [
        '/api/profile?username=example',
        '/api/performance?username=example&saved=1&v=3'
      ]
    ]
  ]) {
    requests.length = 0;
    const effects = [];
    renderOverview(query, { effects });
    const cleanups = effects.map(effect => effect());
    assert.deepEqual(
      requests.map(request => request.url),
      urls
    );
    assert.ok(requests.every(request => !request.signal.aborted));

    for (const cleanup of cleanups) cleanup?.();

    assert.ok(requests.every(request => request.signal.aborted));
  }
});

test('Overview discards speculative games only when the resolved player changes', () => {
  const query = { username: 'Example', mode: 'blitz', period: '30' };
  let player;
  let cursor = 0;
  const Home = loadTs('src/pages/index.tsx', {
    '@/hooks/useRouteUsername': () => 'example',
    '@/features/overview/components/PlayerOverview': () => null,
    react: {
      ...React,
      useEffect() {},
      useState(initial) {
        const index = cursor++;

        if (index === 0) {
          return [
            player
              ? { status: 'success', username: 'example', player }
              : { status: 'idle' },
            () => {}
          ];
        }

        return [initial, () => {}];
      }
    }
  }).default;

  const card = username => {
    cursor = 0;
    player = username ? { profile: { username }, stats: {} } : undefined;
    const overview = Home();
    const main = overview.type(overview.props).props.children[1];

    return main.props.children[1];
  };

  const pending = card();
  const same = card('EXAMPLE');
  assert.equal(same.key, pending.key);
  const renamed = card('NewName');
  assert.notEqual(renamed.key, pending.key);

  const requests = [];
  const replacements = [];
  const router = {
    query,
    isReady: true,
    pathname: '/',
    asPath: '/?username=example&mode=blitz&period=30',
    replace: url => replacements.push(url)
  };
  const PlayerOverview = loadTs(
    'src/features/overview/components/PlayerOverview.tsx',
    {
      'next/router': { useRouter: () => router },
      './ProfileHeader': () => null,
      '@/features/overview/hooks/useRecentPerformance': ({ username }) => {
        requests.push(username);

        return {};
      },
      react: {
        ...React,
        useEffect: effect => effect(),
        useRef: current => ({ current })
      }
    }
  ).default;

  for (const view of [pending, same, renamed]) PlayerOverview(view.props);

  assert.deepEqual(requests, ['example', 'example', 'newname']);
  assert.deepEqual(replacements, []);
});

function renderPlayerOverview(
  stats,
  {
    mode = 'all',
    period = 'all',
    recentPeriods,
    joined,
    timestamp,
    winStreaks = null,
    loading = false
  } = {}
) {
  const modeSlug = mode.replace(/^chess_/, '');
  const query = {
    username: 'example',
    mode: modeSlug,
    ...(period !== 'all' ? { period } : {})
  };
  const PlayerOverview = loadTs(
    'src/features/overview/components/PlayerOverview.tsx',
    {
      'next/router': {
        useRouter: () => ({
          pathname: '/',
          asPath: '/?' + new URLSearchParams(query).toString(),
          isReady: true,
          query,
          push: () => {},
          replace: () => {}
        })
      },
      './ProfileHeader': () => null,
      '@/features/overview/hooks/useRecentPerformance': (
        _,
        loadOlder,
        enabled
      ) => {
        assert.equal(enabled, mode !== 'puzzles');

        if (mode === 'puzzles') assert.equal(loadOlder, false);

        return recentPeriods
          ? { data: { periods: recentPeriods, winStreaks } }
          : { error: !loading };
      }
    }
  ).default;

  return renderToStaticMarkup(
    createElement(PlayerOverview, {
      username: 'example',
      player: { profile: { username: 'example', joined }, stats, timestamp }
    })
  );
}

function renderPuzzles(stats) {
  return renderPlayerOverview(stats, { mode: 'puzzles' });
}

test('All view shows the career peak and current leader independently of the period', () => {
  const calculateStats = loadTs('src/domain/statistics.ts').default;
  const baseStats = {
    chess_rapid: {
      last: { rating: 1510 },
      best: { rating: 1700 },
      record: { win: 10, loss: 5, draw: 2 }
    },
    chess_blitz: {
      last: { rating: 1642 },
      best: { rating: 1680 },
      record: { win: 20, loss: 10, draw: 3 }
    },
    chess_bullet: {
      last: { rating: 1490 },
      record: { win: 8, loss: 12, draw: 0 },
      best: { rating: 1720, date: Date.UTC(2024, 2, 1) / 1000 }
    }
  };
  const stats = { ...baseStats, calculatedStats: calculateStats(baseStats) };

  const allTimeHtml = renderPlayerOverview(stats);
  const leaders =
    /Peak Rating.*>1,720<.*>Bullet · Mar 2024<.*Top Format.*>Blitz<.*>Current Rating 1,642</;
  assert.match(allTimeHtml, leaders);
  assert.match(allTimeHtml, /Games.*>70<.*Win Rate.*>54\.3%</);
  assert.match(allTimeHtml, /Both are independent of the date filter\./);
  assert.doesNotMatch(allTimeHtml, />Rating<|Win Streak/);

  const weeklyHtml = renderPlayerOverview(stats, {
    period: '7',
    recentPeriods: {
      7: { chess_rapid: { record: { win: 3, loss: 1, draw: 0 } } }
    }
  });
  assert.match(weeklyHtml, leaders);
  assert.match(
    weeklyHtml,
    /Games.*>4<.*>0\.6 Per Day<.*Win Rate.*>75\.0%<.*>3 Wins</
  );

  const blitzHtml = renderPlayerOverview(stats, { mode: 'chess_blitz' });
  assert.doesNotMatch(blitzHtml, /Peak Rating|Top Format/);
  assert.match(blitzHtml, />Rating<.*>1,642<.*Win Streak/);
});

test('Rating shows the selected career peak in UTC regardless of the period', () => {
  const record = { win: 6, loss: 2, draw: 0 };
  const stats = {
    chess_rapid: {
      last: { rating: 1584 },
      record,
      best: { rating: 1720, date: Date.UTC(2024, 2, 1) / 1000 }
    },
    chess_blitz: { last: { rating: 1200 }, record, best: { rating: 1390 } },
    chess_bullet: { last: { rating: 950 }, record }
  };

  for (const period of ['all', '7']) {
    const html = renderPlayerOverview(stats, { mode: 'chess_rapid', period });
    assert.match(
      html,
      />Rating<.*>1,584<.*>Peak 1,720 · Mar 2024<.*Win Streak/
    );
  }

  assert.match(
    renderPlayerOverview(stats, { mode: 'chess_blitz' }),
    />Peak 1,390</
  );
  assert.match(
    renderPlayerOverview(stats, { mode: 'chess_bullet' }),
    />No Peak Recorded</
  );
  assert.match(
    renderPlayerOverview(stats),
    /Peak Rating.*>1,720<.*>Rapid · Mar 2024</
  );
});

test('All view handles missing peaks and current ratings independently', () => {
  const calculateStats = loadTs('src/domain/statistics.ts').default;
  const stats = { calculatedStats: calculateStats({}) };
  const html = renderPlayerOverview(stats);
  assert.match(
    html,
    /Peak Rating.*>—<.*No Peak Recorded.*Top Format.*>—<.*No Rating Recorded.*Games.*>0<.*Win Rate.*>—</
  );
  const rapid = {
    last: { rating: 1200 },
    record: { win: 0, loss: 1, draw: 0 }
  };
  const current = { chess_rapid: rapid };
  const currentOnly = renderPlayerOverview({
    ...current,
    calculatedStats: calculateStats(current)
  });
  assert.match(
    currentOnly,
    /No Peak Recorded.*Top Format.*>Rapid<.*Current Rating 1,200/
  );
});

test('tied peaks follow format order and a missing date leaves just the format', () => {
  const mode = {
    last: { rating: 1200 },
    best: { rating: 1300 },
    record: { win: 3, loss: 1, draw: 0 }
  };
  const html = renderPlayerOverview({ chess_blitz: mode, chess_rapid: mode });
  assert.match(html, /Peak Rating.*>1,300<.*>Rapid<.*Top Format/);
  assert.doesNotMatch(html, /Invalid Date/);
});

test('All Time uses account age and handles short, inactive and undated accounts', () => {
  const timestamp = Date.UTC(2026, 11, 15) / 1000;
  const stats = {
    chess_rapid: {
      last: { rating: 900 },
      record: { win: 1, loss: 2, draw: 1 }
    },
    chess_blitz: {
      last: { rating: 800 },
      record: { win: 28, loss: 0, draw: 0 }
    }
  };
  const render = (days, mode = 'all') =>
    renderPlayerOverview(stats, {
      mode,
      timestamp,
      joined: days == null ? undefined : timestamp - days * 86400
    });
  assert.match(render(10), />32<.*>3\.2 Per Day<.*>29 Wins</);
  assert.match(render(10, 'chess_rapid'), />4<.*>0\.4 Per Day<.*>1 Win</);
  assert.match(render(0), />32\.0 Per Day</);
  assert.match(render(1000), />&lt;0\.1 Per Day</);
  assert.match(render(), /Games.*>32<.*>All Time</);
  assert.doesNotMatch(render(), /Per Day|Infinity|NaN/);
});

test('the current rating appears while the streak and rolling metrics are pending', () => {
  const html = renderPlayerOverview(
    {
      chess_rapid: {
        last: { rating: 1250 },
        record: { win: 2, loss: 1, draw: 0 }
      }
    },
    { mode: 'chess_rapid', period: '365', loading: true }
  );
  assert.match(
    html,
    />1,250<.*Win Streak.*data-slot="skeleton".*Games.*data-slot="skeleton".*Win Rate/
  );
  assert.doesNotMatch(html, /No Active Streak|Unavailable|Try Again/);
});

test('a shared All Time view shows lifetime results while the streak is still loading', () => {
  const html = renderPlayerOverview(
    {
      chess_rapid: {
        last: { rating: 1250 },
        record: { win: 3, loss: 1, draw: 0 }
      }
    },
    { mode: 'chess_rapid', loading: true }
  );
  assert.match(
    html,
    />1,250<.*Win Streak.*aria-busy="true".*data-slot="skeleton".*Games.*>4<.*Win Rate.*>75\.0%</
  );
  assert.equal(html.match(/aria-busy="true"/g).length, 1);
  assert.doesNotMatch(html, /No Active Streak|Unavailable|Try Again/);
});

test('Overview distinguishes no wins, no games and unavailable statistics', () => {
  const options = {
    mode: 'chess_rapid',
    period: '30',
    winStreaks: { chess_rapid: { current: 0, since: null } }
  };
  const render = loss =>
    renderPlayerOverview(
      {},
      {
        ...options,
        recentPeriods: {
          30: { chess_rapid: { record: { win: 0, draw: 0, loss } } }
        }
      }
    );
  assert.match(
    render(12),
    />No Peak Recorded<.*>No Active Streak<.*>0\.4 Per Day<.*>0\.0%<.*>0 Wins</
  );
  assert.match(render(0), />0\.0 Per Day<.*Win Rate.*>—<.*>0 Wins</);
  const unavailable = renderPlayerOverview(
    {},
    { ...options, winStreaks: null }
  );
  assert.doesNotMatch(unavailable, /No Active Streak|Per Day|0 Wins/);
});

test('Puzzles shows the peak rating and best Rush run independently of game history', () => {
  const html = renderPuzzles({
    tactics: {
      highest: { rating: 1937, date: Date.UTC(2026, 11, 9) / 1000 },
      lowest: { rating: 1486 }
    },
    puzzleRush: {
      best: { score: 28, totalAttempts: 31 },
      daily: { score: 20, totalAttempts: 22 }
    }
  });
  assert.match(html, />Puzzles<.*Highest Rated.*>1,937<.*Dec 9, 2026/);
  assert.match(html, /Best Puzzle Rush.*>28<.*31 Attempts/);
  assert.doesNotMatch(
    html,
    /Time Period|Rating History|Win Streak|Win Rate|Performance|1,486|22 Attempts/
  );
});

test('Puzzles distinguishes missing records from a zero score', () => {
  const empty = renderPuzzles({});
  assert.equal(empty.match(/>—</g)?.length, 2);
  const partial = renderPuzzles({ puzzleRush: { best: { score: 0 } } });
  assert.match(partial, /Highest Rated.*>—<.*Best Puzzle Rush.*>0</);
  assert.doesNotMatch(partial, /Attempts|Invalid Date/);
});

test('the shared format selector keeps puzzles exclusive to Overview', () => {
  const ModeSelector = loadTs('src/components/ModeSelector.tsx').default;

  for (const props of [{ compact: true }, { hideAll: true }]) {
    const html = renderToStaticMarkup(
      createElement(ModeSelector, {
        ...props,
        value: 'chess_rapid',
        'aria-label': 'Game Format'
      })
    );
    assert.match(html, />Rapid</);
    assert.doesNotMatch(html, /Puzzles/);
  }
});

test('overviewUrl and overviewSelection round-trip mode and period without confusing All + All Time with a new lookup', () => {
  const { overviewSelection, overviewUrl } = loadTs(
    'src/features/overview/routing.ts'
  );
  assert.equal(overviewUrl(), '/');
  assert.equal(overviewUrl('   ', 'chess_blitz', '30'), '/');
  assert.equal(overviewUrl('Example'), '/?username=example');
  assert.equal(
    overviewUrl('Example', 'all', 'all'),
    '/?username=example&mode=all'
  );
  assert.equal(
    overviewUrl('Example', 'puzzles', '30'),
    '/?username=example&mode=puzzles'
  );

  for (const [mode, slug] of [
    ['all', null],
    ['chess_rapid', 'rapid'],
    ['chess_blitz', 'blitz'],
    ['chess_bullet', 'bullet']
  ]) {
    for (const period of ['all', '7', '30', '90', '365']) {
      const url = overviewUrl('Example', mode, period);
      const expected =
        '/?username=example' +
        (slug ? `&mode=${slug}` : period === 'all' ? '&mode=all' : '') +
        (period !== 'all' ? `&period=${period}` : '');
      assert.equal(url, expected);
      assert.deepEqual(
        overviewSelection(
          Object.fromEntries(new URL(url, 'https://example.org').searchParams)
        ),
        { username: 'example', mode, period }
      );
    }
  }

  assert.deepEqual(
    overviewSelection({ username: 'Example', mode: 'puzzles', period: '30' }),
    { username: 'example', mode: 'puzzles', period: 'all' }
  );
  assert.deepEqual(
    overviewSelection({ username: 'Example', mode: 'BLITZ', period: '90' }),
    { username: 'example', mode: 'chess_blitz', period: '90' }
  );
  assert.deepEqual(
    overviewSelection({ username: ['Example'], mode: 'daily', period: '14' }),
    { username: '', mode: 'all', period: 'all' }
  );
  assert.deepEqual(overviewSelection({ mode: ['blitz'], period: ['30'] }), {
    username: '',
    mode: 'all',
    period: 'all'
  });
});

test('new lookups resolve the top format and wait for its own year of games', () => {
  const router = {
    isReady: true,
    pathname: '/',
    asPath: '/?username=example',
    query: { username: 'example' },
    replace(url) {
      this.asPath = url;
    }
  };
  const empty = { record: { win: 0, draw: 0, loss: 0 } };
  const played = { record: { win: 0, draw: 1, loss: 0 } };
  const year = { chess_rapid: played, chess_blitz: empty };
  let data;
  let loadOlder;
  let shareUrl;
  const PlayerOverview = loadTs(
    'src/features/overview/components/PlayerOverview.tsx',
    {
      'next/router': { useRouter: () => router },
      react: {
        ...React,
        useRef: current => ({ current }),
        useEffect: effect => effect()
      },
      './ProfileHeader': props => {
        shareUrl = props.shareUrl;

        return null;
      },
      '@/features/overview/hooks/useRecentPerformance': (_, backfill) => {
        loadOlder =
          typeof backfill === 'function' ? !!data && backfill(data) : backfill;

        return { data, loadingOlder: loadOlder, error: !data };
      }
    }
  ).default;
  const stats = {
    chess_rapid: { ...played, last: { rating: 1400 } },
    chess_blitz: { ...played, last: { rating: 1600 } }
  };
  stats.calculatedStats = loadTs('src/domain/statistics.ts').default(stats);
  const render = () =>
    PlayerOverview({
      username: 'example',
      player: { profile: { username: 'example' }, stats }
    });
  renderToStaticMarkup(render());
  assert.equal(router.asPath, '/?username=example');
  assert.equal(shareUrl, '/?username=example');
  data = { periods: { 365: year } };
  const waiting = PlayerOverview({ username: 'example' });
  assert.match(renderToStaticMarkup(waiting), /Loading profile/);
  assert.equal(router.asPath, '/?username=example');
  assert.equal(loadOlder, false);
  renderToStaticMarkup(render());
  assert.equal(router.asPath, '/?username=example&mode=blitz');
  assert.equal(shareUrl, '/?username=example&mode=blitz');
  assert.equal(loadOlder, true);

  router.query = { username: 'example', mode: 'blitz', period: '365' };
  render();
  assert.equal(router.asPath, '/?username=example&mode=blitz&period=365');
  assert.equal(loadOlder, false);

  router.query = { username: 'example' };
  router.asPath = '/?username=example';
  year.chess_blitz = played;
  render();
  assert.equal(router.asPath, '/?username=example&mode=blitz&period=365');
  assert.equal(loadOlder, false);

  stats.calculatedStats.bestRating = null;
  render();
  assert.equal(router.asPath, '/?username=example&period=365');
  year.chess_rapid = year.chess_blitz = empty;
  render();
  assert.equal(router.asPath, '/?username=example&mode=all');
  assert.equal(loadOlder, false);
});

test('PlayerOverview syncs mode and period to the URL and passes the share URL to Copy Link', () => {
  const pushed = [];
  const replaced = [];
  const effects = [];
  const router = {
    pathname: '/',
    asPath: '/?username=Example&mode=blitz&period=30',
    isReady: true,
    query: { username: 'Example', mode: 'blitz', period: '30' },
    push(url, as, opts) {
      pushed.push({ url, as, opts });
      router.asPath = url;
      router.query = Object.fromEntries(
        new URL(url, 'https://example.org').searchParams
      );
    },
    replace(url, as, opts) {
      replaced.push({ url, as, opts });
      router.asPath = url;
      router.query = Object.fromEntries(
        new URL(url, 'https://example.org').searchParams
      );
    }
  };
  let capturedHref;
  const periodRef = { current: 'all' };
  const PlayerOverview = loadTs(
    'src/features/overview/components/PlayerOverview.tsx',
    {
      'next/router': { useRouter: () => router },
      react: {
        ...React,
        useRef: () => periodRef,
        useEffect: fn => effects.push(fn)
      },
      'next/image': () => null,
      '../../../../public/defaultImage.jpg': '',
      '@/components/CopyLinkButton': ({ href }) => {
        capturedHref = href;

        return null;
      },
      '@/features/overview/hooks/useRecentPerformance': () => ({
        data: {
          timestamp: 0,
          ratings: { chess_rapid: [], chess_blitz: [], chess_bullet: [] },
          history: [],
          periods: {
            30: { chess_blitz: { record: { win: 5, draw: 1, loss: 4 } } }
          }
        }
      })
    }
  ).default;

  const find = (node, matches) => {
    if (Array.isArray(node))
      return node.map(child => find(child, matches)).find(Boolean);

    if (!node?.props) return undefined;

    return matches(node) ? node : find(node.props.children, matches);
  };

  const renderCard = () => {
    effects.length = 0;
    const tree = PlayerOverview({
      username: 'example',
      player: {
        profile: { username: 'Example' },
        stats: {
          chess_blitz: {
            last: { rating: 1500 },
            record: { win: 10, draw: 2, loss: 8 }
          }
        }
      }
    });
    const header = find(
      tree,
      node =>
        typeof node.type === 'function' && node.type.name === 'ProfileHeader'
    );
    renderToStaticMarkup(header);

    return tree;
  };

  let tree = renderCard();
  assert.equal(capturedHref, '/?username=example&mode=blitz&period=30');
  assert.equal(
    find(tree, node => node.props['aria-label'] === 'Game Format').props.value,
    'chess_blitz'
  );
  assert.equal(
    find(tree, node => node.props['aria-label'] === 'Time Period').props.value,
    '30'
  );

  // Non-canonical username casing is replaced shallowly without scroll.
  for (const effect of effects) effect();

  assert.deepEqual(replaced, [
    {
      url: '/?username=example&mode=blitz&period=30',
      as: undefined,
      opts: { shallow: true, scroll: false }
    }
  ]);

  // Changing period updates the URL via shallow push.
  find(tree, node => node.props['aria-label'] === 'Time Period').props.onChange(
    {
      target: { value: '90' }
    }
  );
  assert.deepEqual(pushed.at(-1), {
    url: '/?username=example&mode=blitz&period=90',
    as: undefined,
    opts: { shallow: true, scroll: false }
  });

  // Switching to puzzles omits period from both the URL and Copy Link href.
  tree = renderCard();

  for (const effect of effects) effect();

  assert.equal(capturedHref, '/?username=example&mode=blitz&period=90');
  find(
    tree,
    node => node.props['aria-label'] === 'Game Format'
  ).props.onValueChange('puzzles');
  assert.equal(pushed.at(-1).url, '/?username=example&mode=puzzles');
  tree = renderCard();

  for (const effect of effects) effect();

  assert.equal(capturedHref, '/?username=example&mode=puzzles');

  find(
    tree,
    node => node.props['aria-label'] === 'Game Format'
  ).props.onValueChange('chess_rapid');
  assert.equal(pushed.at(-1).url, '/?username=example&mode=rapid&period=90');
  tree = renderCard();
  assert.equal(
    find(tree, node => node.props['aria-label'] === 'Time Period').props.value,
    '90'
  );
});

test('CopyLinkButton copies the full URL including mode and period query params', async () => {
  const copied = [];
  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const prevNavigator = Object.getOwnPropertyDescriptor(
    globalThis,
    'navigator'
  );
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { location: { origin: 'https://chess.example' } }
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      clipboard: {
        writeText: async text => {
          copied.push(text);
        }
      }
    }
  });

  try {
    const CopyLinkButton = loadTs('src/components/CopyLinkButton.tsx', {
      react: {
        ...React,
        useState: initial => [initial, () => {}],
        useEffect: () => {}
      }
    }).default;
    const tree = CopyLinkButton({
      href: '/?username=example&mode=blitz&period=30'
    });

    const find = (node, matches) => {
      if (Array.isArray(node))
        return node.map(child => find(child, matches)).find(Boolean);

      if (!node?.props) return undefined;

      return matches(node) ? node : find(node.props.children, matches);
    };

    const button = find(tree, node => typeof node.props.onClick === 'function');
    await button.props.onClick();
    assert.deepEqual(copied, [
      'https://chess.example/?username=example&mode=blitz&period=30'
    ]);
  } finally {
    if (prevWindow) Object.defineProperty(globalThis, 'window', prevWindow);
    else delete globalThis.window;

    if (prevNavigator)
      Object.defineProperty(globalThis, 'navigator', prevNavigator);
    else delete globalThis.navigator;
  }
});

function renderProfileHeader(profile) {
  const ProfileHeader = loadTs(
    'src/features/overview/components/ProfileHeader.tsx',
    {
      'next/image': () => null,
      '../../../../public/defaultImage.jpg': '/defaultImage.jpg'
    }
  ).default;

  return renderToStaticMarkup(createElement(ProfileHeader, { profile }));
}

test('ProfileHeader shows Member Since next to Last Online when joined is present', () => {
  const html = renderProfileHeader({
    username: 'hikaru',
    name: 'Hikaru Nakamura',
    url: 'https://www.chess.com/member/hikaru',
    location: 'Sunrise, Florida',
    lastOnline: Date.UTC(2026, 11, 14, 12, 0, 0) / 1000,
    joined: Date.UTC(2014, 0, 15, 12, 0, 0) / 1000
  });
  assert.match(
    html,
    /<time[^>]*capitalize[^>]*>.*Last Online .*Member Since Jan 2014/
  );
  assert.match(html, /dateTime="2014-01-15"|datetime="2014-01-15"/);
});

test('ProfileHeader omits Member Since when joined is missing or invalid', () => {
  for (const joined of [undefined, 0, Number.NaN]) {
    const html = renderProfileHeader({
      username: 'example',
      name: '',
      url: 'https://www.chess.com/member/example',
      joined
    });
    assert.doesNotMatch(html, /Member Since|Invalid DateTime/);
  }
});

test('switching players clears Overview filters but keeps History filters', () => {
  let next;
  const router = {
    isReady: true,
    pathname: '/',
    query: { username: 'first', mode: 'bullet', period: '7' },
    push(route) {
      next = route.query;
    }
  };
  const { default: UsernameSearch } = loadTs(
    'src/components/UsernameSearch.tsx',
    {
      'next/router': { useRouter: () => router },
      react: {
        ...React,
        useEffect() {},
        useRef: () => ({ current: null }),
        useState: () => ['Second', () => {}]
      }
    }
  );
  const submit = () =>
    UsernameSearch({ selectedUsername: 'first', compact: true }).props.onSubmit(
      { preventDefault() {} }
    );
  submit();
  assert.deepEqual(next, { username: 'second' });
  router.pathname = '/history';
  router.query = { username: 'first', mode: 'rapid' };
  submit();
  assert.deepEqual(next, { username: 'second', mode: 'rapid' });
});

test('direct links and browser history restore pinned filters without pushing new entries', () => {
  const router = {
    pathname: '/',
    isReady: true,
    push: assert.fail,
    replace: assert.fail
  };
  const lastPeriod = { current: 'all' };
  const renderFilters = loadTs(
    'src/features/overview/hooks/useOverviewFilters.ts',
    {
      'next/router': { useRouter: () => router },
      react: { useRef: () => lastPeriod, useEffect: effect => effect() },
      '@/features/overview/hooks/useRecentPerformance': () => ({})
    }
  ).default;
  const player = {
    profile: { username: 'Renamed' },
    stats: { calculatedStats: { bestRating: { type: 'chess_blitz' } } }
  };

  for (const [params, mode, period] of [
    ['mode=puzzles', 'puzzles', 'all'],
    ['period=30', 'all', '30'],
    ['mode=bullet', 'chess_bullet', 'all'],
    ['mode=rapid&period=7', 'chess_rapid', '7'],
    ['mode=bullet', 'chess_bullet', 'all'],
    ['period=30', 'all', '30'],
    ['mode=bullet', 'chess_bullet', 'all']
  ]) {
    router.asPath = '/?username=example&' + params;
    router.query = Object.fromEntries(
      new URLSearchParams(router.asPath.slice(2))
    );
    const view = renderFilters('renamed', player);
    assert.equal(view.selectedMode, mode);
    assert.equal(view.selectedPeriod, period);
    assert.equal(view.shareUrl, '/?username=renamed&' + params);
    view.selectMode(mode);
    view.selectPeriod('invalid');
  }
});
