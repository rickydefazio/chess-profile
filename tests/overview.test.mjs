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
  assert.match(html, /data-slot="skeleton".*Top Rating.*Games.*Win Rate.*Rating History.*Performance/);
  assert.doesNotMatch(html, /Explore any|role="progressbar"/);
});

test('a ready route without a username shows the landing search', () => {
  const html = renderOverview({});
  assert.match(html, /Explore any/);
  assert.match(html, /role="search"/);
  assert.doesNotMatch(html, /Player Overview|Loading profile|data-slot="skeleton"/);
});

function renderProfileCard(stats, { mode = 'all', period = 'all', recentPeriods } = {}) {
  const initialState = [mode, period];
  const ProfileCard = loadTs('src/components/ProfileCard.tsx', {
    './ProfileHeader': () => null,
    '@/hooks/useRecentPerformance': (_, loadOlder) => {
      if (mode === 'puzzles') assert.equal(loadOlder, false);
      return recentPeriods ? { data: { periods: recentPeriods } } : { error: true };
    },
    react: {
      ...React,
      useState: initial => React.useState(initialState.shift() ?? initial)
    }
  }).default;
  return renderToStaticMarkup(createElement(ProfileCard, {
    profile: { username: 'example' }, stats, winStreaks: null
  }));
}

function renderPuzzles(stats) {
  return renderProfileCard(stats, { mode: 'puzzles' });
}

test('All mode displays the highest current rating and its mode independently of the period', () => {
  const calculateStats = loadTs('src/utils/calculateStats.ts').default;
  const baseStats = {
    chess_rapid: { last: { rating: 1510 }, record: { win: 10, loss: 5, draw: 2 } },
    chess_blitz: { last: { rating: 1642 }, record: { win: 20, loss: 10, draw: 3 } },
    chess_bullet: { last: { rating: 1490 }, record: { win: 8, loss: 12, draw: 0 } }
  };
  const stats = { ...baseStats, calculatedStats: calculateStats(baseStats) };

  const allTimeHtml = renderProfileCard(stats);
  assert.match(allTimeHtml, /Top Rating.*>1,642<.*>Blitz<.*Games.*>70<.*Win Rate.*>54\.3%</);
  assert.match(allTimeHtml, /Top rating is the highest current rating and is independent of the date filter\./);
  assert.doesNotMatch(allTimeHtml, />Rating<|Win Streak/);

  const weeklyHtml = renderProfileCard(stats, {
    period: '7',
    recentPeriods: {
      7: { chess_rapid: { record: { win: 3, loss: 1, draw: 0 } } }
    }
  });
  assert.match(weeklyHtml, /Top Rating.*>1,642<.*>Blitz<.*Games.*>4<.*Win Rate.*>75\.0%</);

  const blitzHtml = renderProfileCard(stats, { mode: 'chess_blitz' });
  assert.doesNotMatch(blitzHtml, /Top Rating/);
  assert.match(blitzHtml, />Rating<.*>1,642<.*Win Streak/);
});

test('All mode renders a dash without a mode label when no current rating exists', () => {
  const calculateStats = loadTs('src/utils/calculateStats.ts').default;
  const stats = { calculatedStats: calculateStats({}) };
  const html = renderProfileCard(stats);
  assert.match(html, /Top Rating.*>—<.*Games.*>0<.*Win Rate.*>—</);
  const topRatingCard = html.match(/Top Rating[\s\S]*?Games/)?.[0] ?? '';
  assert.doesNotMatch(topRatingCard, /Rapid|Blitz|Bullet/);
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

test('the shared mode selector keeps puzzles exclusive to Overview', () => {
  const ModeSelector = loadTs('src/components/ModeSelector.tsx').default;
  for (const props of [{ compact: true }, { hideAll: true }]) {
    const html = renderToStaticMarkup(createElement(ModeSelector, {
      ...props, value: 'chess_rapid', 'aria-label': 'Game Mode'
    }));
    assert.match(html, />Rapid</);
    assert.doesNotMatch(html, /Puzzles/);
  }
});
