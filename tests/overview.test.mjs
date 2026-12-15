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
  assert.match(html, /data-slot="skeleton".*Games.*Win Rate.*Rating History.*Performance/);
  assert.doesNotMatch(html, /Explore any|role="progressbar"/);
});

test('a ready route without a username shows the landing search', () => {
  const html = renderOverview({});
  assert.match(html, /Explore any/);
  assert.match(html, /role="search"/);
  assert.doesNotMatch(html, /Player Overview|Loading profile|data-slot="skeleton"/);
});

function renderPuzzles(stats) {
  const initialState = ['puzzles', 'all'];
  const ProfileCard = loadTs('src/components/ProfileCard.tsx', {
    './ProfileHeader': () => null,
    '@/hooks/useRecentPerformance': (_, loadOlder) => {
      assert.equal(loadOlder, false);
      return { error: true };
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
