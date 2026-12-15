import assert from 'node:assert/strict';
import { test } from 'node:test';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadTs } from './helpers.mjs';

function renderOverview(query, { isReady = true, server = false } = {}) {
  const Home = loadTs('src/pages/index.tsx', {
    'next/router': { useRouter: () => ({ query, isReady }) },
    '@/components/ProfileCard': { default: () => null },
    // Read the client snapshot without running effects or fetching a profile.
    react: server
      ? React
      : { ...React, useSyncExternalStore: (_, getSnapshot) => getSnapshot() }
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
  assert.match(html, /data-slot="skeleton".*Top Rating.*Top Format.*Games.*Win Rate.*Rating History.*Performance/);
  assert.doesNotMatch(html, /Explore any|role="progressbar"/);
});

test('a ready route without a username shows the landing search', () => {
  const html = renderOverview({});
  assert.match(html, /Explore any/);
  assert.match(html, /role="search"/);
  assert.doesNotMatch(html, /Player Overview|Loading profile|data-slot="skeleton"/);
});

function renderProfileCard(stats, { mode = 'all', period = 'all', recentPeriods } = {}) {
  const modeSlug = mode.replace(/^chess_/, '');
  const query = {
    username: 'example',
    ...(modeSlug !== 'all' ? { mode: modeSlug } : {}),
    ...(period !== 'all' ? { period } : {})
  };
  const ProfileCard = loadTs('src/components/ProfileCard.tsx', {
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
    '@/hooks/useRecentPerformance': (_, loadOlder) => {
      if (mode === 'puzzles') assert.equal(loadOlder, false);
      return recentPeriods ? { data: { periods: recentPeriods } } : { error: true };
    }
  }).default;
  return renderToStaticMarkup(createElement(ProfileCard, {
    profile: { username: 'example' }, stats, winStreaks: null
  }));
}

function renderPuzzles(stats) {
  return renderProfileCard(stats, { mode: 'puzzles' });
}

test('All view displays Top Rating and Top Format side by side independently of the period', () => {
  const calculateStats = loadTs('src/utils/calculateStats.ts').default;
  const baseStats = {
    chess_rapid: { last: { rating: 1510 }, record: { win: 10, loss: 5, draw: 2 } },
    chess_blitz: { last: { rating: 1642 }, record: { win: 20, loss: 10, draw: 3 } },
    chess_bullet: { last: { rating: 1490 }, record: { win: 8, loss: 12, draw: 0 } }
  };
  const stats = { ...baseStats, calculatedStats: calculateStats(baseStats) };

  const allTimeHtml = renderProfileCard(stats);
  assert.match(allTimeHtml, /Top Rating.*>1,642<.*Top Format.*>Blitz<.*Games.*>70<.*Win Rate.*>54\.3%</);
  assert.match(allTimeHtml, /Top rating and top format reflect the highest current rating and are independent of the date filter\./);
  assert.doesNotMatch(allTimeHtml, />Rating<|Win Streak/);

  const weeklyHtml = renderProfileCard(stats, {
    period: '7',
    recentPeriods: {
      7: { chess_rapid: { record: { win: 3, loss: 1, draw: 0 } } }
    }
  });
  assert.match(weeklyHtml, /Top Rating.*>1,642<.*Top Format.*>Blitz<.*Games.*>4<.*Win Rate.*>75\.0%</);

  const blitzHtml = renderProfileCard(stats, { mode: 'chess_blitz' });
  assert.doesNotMatch(blitzHtml, /Top Rating|Top Format/);
  assert.match(blitzHtml, />Rating<.*>1,642<.*Win Streak/);
});

test('All view renders dashes for Top Rating and Top Format when no current rating exists', () => {
  const calculateStats = loadTs('src/utils/calculateStats.ts').default;
  const stats = { calculatedStats: calculateStats({}) };
  const html = renderProfileCard(stats);
  assert.match(html, /Top Rating.*>—<.*Top Format.*>—<.*Games.*>0<.*Win Rate.*>—</);
});

test('Puzzles shows the peak rating and best Rush run independently of game history', () => {
  const html = renderPuzzles({
    tactics: {
      highest: { rating: 1937, date: Date.UTC(2026, 11, 9) / 1000 },
      lowest: { rating: 1486 }
    },
    puzzle_rush: {
      best: { score: 28, total_attempts: 31 },
      daily: { score: 20, total_attempts: 22 }
    }
  });
  assert.match(html, />Puzzles<.*Highest Rated.*>1,937<.*Dec 9, 2026/);
  assert.match(html, /Best Puzzle Rush.*>28<.*31 attempts/);
  assert.doesNotMatch(html, /Time Period|Rating History|Win Streak|Win Rate|Performance|1,486|22 attempts/);
});

test('Puzzles distinguishes missing records from a zero score', () => {
  const empty = renderPuzzles({});
  assert.equal(empty.match(/>—</g)?.length, 2);
  const partial = renderPuzzles({ puzzle_rush: { best: { score: 0 } } });
  assert.match(partial, /Highest Rated.*>—<.*Best Puzzle Rush.*>0</);
  assert.doesNotMatch(partial, /attempts|Invalid Date/);
});

test('the shared format selector keeps puzzles exclusive to Overview', () => {
  const ModeSelector = loadTs('src/components/ModeSelector.tsx').default;
  for (const props of [{ compact: true }, { hideAll: true }]) {
    const html = renderToStaticMarkup(createElement(ModeSelector, {
      ...props, value: 'chess_rapid', 'aria-label': 'Game Format'
    }));
    assert.match(html, />Rapid</);
    assert.doesNotMatch(html, /Puzzles/);
  }
});

test('overviewUrl and overviewSelection round-trip mode and period while omitting defaults', () => {
  const { overviewSelection, overviewUrl } = loadTs('src/utils/overview.ts');
  assert.equal(overviewUrl(), '/');
  assert.equal(overviewUrl('   ', 'chess_blitz', '30'), '/');
  assert.equal(overviewUrl('Example'), '/?username=example');
  assert.equal(overviewUrl('Example', 'all', 'all'), '/?username=example');
  assert.equal(overviewUrl('Example', 'puzzles', '30'), '/?username=example&mode=puzzles');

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
        (slug ? `&mode=${slug}` : '') +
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
  assert.deepEqual(
    overviewSelection({ mode: ['blitz'], period: ['30'] }),
    { username: '', mode: 'all', period: 'all' }
  );
});

test('ProfileCard syncs mode and period to the URL and passes the share URL to Copy Link', () => {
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
  const ProfileCard = loadTs('src/components/ProfileCard.tsx', {
    'next/router': { useRouter: () => router },
    react: { ...React, useEffect: fn => effects.push(fn) },
    'next/image': () => null,
    '../../public/defaultImage.jpg': '',
    './CopyProfileLinkButton': ({ href }) => {
      capturedHref = href;
      return null;
    },
    '@/hooks/useRecentPerformance': () => ({
      data: {
        timestamp: 0,
        ratings: { chess_rapid: [], chess_blitz: [], chess_bullet: [] },
        history: [],
        periods: { 30: { chess_blitz: { record: { win: 5, draw: 1, loss: 4 } } } }
      }
    })
  }).default;
  const find = (node, matches) => {
    if (Array.isArray(node)) return node.map(child => find(child, matches)).find(Boolean);
    if (!node?.props) return undefined;
    return matches(node) ? node : find(node.props.children, matches);
  };
  const renderCard = () => {
    effects.length = 0;
    const tree = ProfileCard({
      profile: { username: 'Example' },
      stats: { chess_blitz: { last: { rating: 1500 }, record: { win: 10, draw: 2, loss: 8 } } },
      winStreaks: null
    });
    const header = find(tree, node => typeof node.type === 'function' && node.type.name === 'ProfileHeader');
    renderToStaticMarkup(header);
    return tree;
  };

  let tree = renderCard();
  assert.equal(capturedHref, '/?username=example&mode=blitz&period=30');
  assert.equal(find(tree, node => node.props['aria-label'] === 'Game Format').props.value, 'chess_blitz');
  assert.equal(find(tree, node => node.props['aria-label'] === 'Time Period').props.value, '30');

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
  find(tree, node => node.props['aria-label'] === 'Time Period').props.onChange({
    target: { value: '90' }
  });
  assert.deepEqual(pushed.at(-1), {
    url: '/?username=example&mode=blitz&period=90',
    as: undefined,
    opts: { shallow: true, scroll: false }
  });

  // Switching to puzzles omits period from both the URL and Copy Link href.
  tree = renderCard();
  assert.equal(capturedHref, '/?username=example&mode=blitz&period=90');
  find(tree, node => node.props['aria-label'] === 'Game Format').props.onValueChange('puzzles');
  assert.equal(pushed.at(-1).url, '/?username=example&mode=puzzles');
  renderCard();
  assert.equal(capturedHref, '/?username=example&mode=puzzles');
});

test('CopyProfileLinkButton copies the full URL including mode and period query params', async () => {
  const copied = [];
  const prevWindow = globalThis.window;
  const prevNavigator = globalThis.navigator;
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
    const CopyProfileLinkButton = loadTs('src/components/CopyProfileLinkButton.tsx', {
      react: {
        ...React,
        useState: initial => [initial, () => {}],
        useEffect: () => {}
      }
    }).default;
    const tree = CopyProfileLinkButton({
      href: '/?username=example&mode=blitz&period=30'
    });
    const find = (node, matches) => {
      if (Array.isArray(node)) return node.map(child => find(child, matches)).find(Boolean);
      if (!node?.props) return undefined;
      return matches(node) ? node : find(node.props.children, matches);
    };
    const button = find(tree, node => typeof node.props.onClick === 'function');
    await button.props.onClick();
    assert.deepEqual(copied, [
      'https://chess.example/?username=example&mode=blitz&period=30'
    ]);
  } finally {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: prevWindow
    });
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: prevNavigator
    });
  }
});

function renderProfileHeader(profile) {
  const ProfileHeader = loadTs('src/components/ProfileHeader.tsx', {
    'next/image': () => null,
    '../../public/defaultImage.jpg': '/defaultImage.jpg'
  }).default;
  return renderToStaticMarkup(createElement(ProfileHeader, { profile }));
}

test('ProfileHeader shows Member since next to Last online when joined is present', () => {
  const html = renderProfileHeader({
    username: 'hikaru',
    name: 'Hikaru Nakamura',
    url: 'https://www.chess.com/member/hikaru',
    location: 'Sunrise, Florida',
    last_online: Date.UTC(2026, 11, 14, 12, 0, 0) / 1000,
    joined: Date.UTC(2014, 0, 15, 12, 0, 0) / 1000
  });
  assert.match(html, /Last online .*Member since Jan 2014/);
  assert.match(html, /dateTime="2014-01-15"|datetime="2014-01-15"/);
});

test('ProfileHeader omits Member since when joined is missing or invalid', () => {
  for (const joined of [undefined, 0, Number.NaN]) {
    const html = renderProfileHeader({
      username: 'example',
      name: '',
      url: 'https://www.chess.com/member/example',
      joined
    });
    assert.doesNotMatch(html, /Member since|Invalid DateTime/);
  }
});
