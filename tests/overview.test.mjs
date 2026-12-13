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
