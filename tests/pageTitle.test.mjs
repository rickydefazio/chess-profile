import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadTs } from './helpers.mjs';

const { pageTitle } = loadTs('src/lib/pageTitle.ts');

function extractTitle(html) {
  return html.match(/<title>([^<]*)<\/title>/)?.[1];
}

const headOverride = {
  'next/head': ({ children }) => children
};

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
