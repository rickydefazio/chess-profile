import assert from 'node:assert/strict';
import { test } from 'node:test';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadTs } from './helpers.mjs';

const { pageTitle } = loadTs('src/lib/pageTitle.ts');

function extractTitle(html) {
  return html.match(/<title>([^<]*)<\/title>/)?.[1];
}

const headOverride = {
  'next/head': ({ children }) => children
};

function clientReact(extra = {}) {
  return {
    ...React,
    useSyncExternalStore: (_, getSnapshot) => getSnapshot(),
    ...extra
  };
}

test('pageTitle formats default, section-only, and subject-scoped titles', () => {
  assert.equal(pageTitle(), 'Chess Profile');
  assert.equal(pageTitle(''), 'Chess Profile');
  assert.equal(pageTitle('History'), 'History | Chess Profile');
  assert.equal(pageTitle('History', ''), 'History | Chess Profile');
  assert.equal(
    pageTitle('History', 'rdefazio'),
    'rdefazio · History | Chess Profile'
  );
  assert.equal(
    pageTitle('Overview', 'rdefazio'),
    'rdefazio · Overview | Chess Profile'
  );
  assert.equal(
    pageTitle('Compare', 'rdefazio vs hikaru'),
    'rdefazio vs hikaru · Compare | Chess Profile'
  );
  assert.equal(
    pageTitle('  History  ', '  rdefazio  '),
    'rdefazio · History | Chess Profile'
  );
});

test('Overview sets default title on landing/not-found and player title when viewing a profile', () => {
  function renderHome(
    query,
    { isReady = true, server = false, stateOverrides } = {}
  ) {
    const initialStates = stateOverrides ? [...stateOverrides] : null;
    const reactMock = server
      ? React
      : clientReact(
          initialStates
            ? {
                useState: initial =>
                  React.useState(
                    initialStates.length ? initialStates.shift() : initial
                  )
              }
            : {}
        );
    const Home = loadTs('src/pages/index.tsx', {
      ...headOverride,
      'next/router': { useRouter: () => ({ query, isReady }) },
      '@/features/overview/components/PlayerOverview': () => null,
      react: reactMock
    }).default;

    return extractTitle(renderToStaticMarkup(createElement(Home)));
  }

  assert.equal(renderHome({}, { server: true }), 'Chess Profile');
  assert.equal(renderHome({}, { isReady: false }), 'Chess Profile');
  assert.equal(renderHome({}), 'Chess Profile');
  assert.equal(
    renderHome({ username: 'rdefazio' }),
    'rdefazio · Overview | Chess Profile'
  );
  assert.equal(
    renderHome(
      { username: 'rdefazio' },
      {
        stateOverrides: [
          {
            status: 'success',
            username: 'rdefazio',
            player: { profile: { username: 'RDeFazio' } }
          }
        ]
      }
    ),
    'RDeFazio · Overview | Chess Profile'
  );
  assert.equal(
    renderHome(
      { username: 'missing' },
      {
        stateOverrides: [
          { status: 'error', username: 'missing', message: 'Player not found' }
        ]
      }
    ),
    'Chess Profile'
  );
});

test('History sets section title by default and player title when a username is present', () => {
  function renderHistory(query, { isReady = true, server = false } = {}) {
    const History = loadTs('src/pages/history.tsx', {
      ...headOverride,
      'next/router': { useRouter: () => ({ query, isReady }) },
      '@/features/history/hooks/useGameArchive': () => ({ games: [] }),
      react: server ? React : clientReact()
    }).default;

    return extractTitle(renderToStaticMarkup(createElement(History)));
  }

  assert.equal(renderHistory({}, { server: true }), 'History | Chess Profile');
  assert.equal(
    renderHistory({}, { isReady: false }),
    'History | Chess Profile'
  );
  assert.equal(renderHistory({}), 'History | Chess Profile');
  assert.equal(
    renderHistory({ username: 'rdefazio' }),
    'rdefazio · History | Chess Profile'
  );
});

test('Compare sets section title, single-player title, and matchup title', () => {
  function renderCompare(query, { isReady = true, server = false } = {}) {
    const Compare = loadTs('src/pages/compare.tsx', {
      ...headOverride,
      'next/router': {
        useRouter: () => ({
          query,
          isReady,
          asPath: '/compare',
          events: { on() {}, off() {} },
          push() {},
          replace() {}
        })
      },
      '@/features/compare/components/Matchup': () => null,
      react: server ? React : clientReact()
    }).default;

    return extractTitle(renderToStaticMarkup(createElement(Compare)));
  }

  assert.equal(renderCompare({}, { server: true }), 'Compare | Chess Profile');
  assert.equal(
    renderCompare({}, { isReady: false }),
    'Compare | Chess Profile'
  );
  assert.equal(renderCompare({}), 'Compare | Chess Profile');
  assert.equal(
    renderCompare({ username: 'rdefazio' }),
    'rdefazio · Compare | Chess Profile'
  );
  assert.equal(
    renderCompare({ opponent: 'hikaru' }),
    'hikaru · Compare | Chess Profile'
  );
  assert.equal(
    renderCompare({ username: 'rdefazio', opponent: 'hikaru' }),
    'rdefazio vs hikaru · Compare | Chess Profile'
  );
  assert.equal(
    renderCompare({ username: 'rdefazio', opponent: 'rdefazio' }),
    'rdefazio · Compare | Chess Profile'
  );
});

test('SectionPlaceholder uses the shared page title format', () => {
  const SectionPlaceholder = loadTs(
    'src/components/SectionPlaceholder.tsx',
    headOverride
  ).default;
  const html = renderToStaticMarkup(
    createElement(SectionPlaceholder, {
      title: 'Practice',
      description: 'Coming soon.'
    })
  );
  assert.equal(extractTitle(html), 'Practice | Chess Profile');
});
