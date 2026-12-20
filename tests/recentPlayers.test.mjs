import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadTs } from './helpers.mjs';

const {
  clearRecentPlayers,
  readRecentPlayers,
  rememberPlayer,
  removeRecentPlayer
} = loadTs('src/lib/storage/recentPlayers.ts');

function storage(t) {
  const entries = new Map();
  globalThis.window = {
    localStorage: {
      getItem: key => entries.get(key) ?? null,
      setItem: (key, value) => entries.set(key, value),
      removeItem: key => entries.delete(key)
    }
  };
  t.after(() => delete globalThis.window);

  return entries;
}

test('searches keep the five most recent distinct players in order', t => {
  const entries = storage(t);

  for (const player of ['a', 'b', 'c', 'd', 'e', 'b', 'f']) {
    rememberPlayer(player);
  }

  const expected = ['f', 'b', 'e', 'd', 'c'];
  assert.deepEqual(JSON.parse(entries.values().next().value), expected);
  assert.deepEqual(readRecentPlayers(), expected);
});

test('removing a player preserves order and clearing only removes recent players', t => {
  const entries = storage(t);
  entries.set('other', 'keep');

  for (const player of ['a', 'b', 'c']) rememberPlayer(player);

  assert.deepEqual(removeRecentPlayer('b'), ['c', 'a']);
  assert.deepEqual(readRecentPlayers(), ['c', 'a']);
  assert.deepEqual(clearRecentPlayers(), []);
  assert.deepEqual(readRecentPlayers(), []);
  assert.deepEqual([...entries], [['other', 'keep']]);

  rememberPlayer('a');
  assert.deepEqual(removeRecentPlayer('a'), []);
  assert.deepEqual([...entries], [['other', 'keep']]);
});

test('invalid or blocked storage does not prevent searching', t => {
  const entries = storage(t);
  rememberPlayer('first');
  const key = entries.keys().next().value;
  entries.set(key, '{');
  assert.deepEqual(readRecentPlayers(), []);
  rememberPlayer('next');
  assert.deepEqual(readRecentPlayers(), ['next']);
  entries.set(key, JSON.stringify([null, ' ', 'Next', 1, 'next']));
  assert.deepEqual(readRecentPlayers(), ['next']);

  Object.defineProperty(window, 'localStorage', {
    get() {
      throw new Error('Storage blocked');
    }
  });
  assert.deepEqual(readRecentPlayers(), []);
  assert.doesNotThrow(() => rememberPlayer('another'));
  assert.doesNotThrow(() => removeRecentPlayer('another'));
  assert.doesNotThrow(() => clearRecentPlayers());
});

test('recent chips appear only on empty searches with saved players', t => {
  storage(t);
  const { default: UsernameSearch } = loadTs(
    'src/components/UsernameSearch.tsx',
    {
      'next/router': { useRouter: () => ({ isReady: true }) }
    }
  );
  const render = (selectedUsername = '', compact = false) =>
    renderToStaticMarkup(
      createElement(UsernameSearch, { selectedUsername, compact })
    );

  assert.doesNotMatch(render(), /Recently Viewed/);
  rememberPlayer('hikaru');
  assert.match(
    render(),
    /Recently Viewed.*Clear All.*title="@hikaru".*aria-label="Remove hikaru From Recently Viewed" title="Remove hikaru From Recently Viewed"/
  );
  assert.doesNotMatch(render('another', true), /Recently Viewed|hikaru/);
  assert.doesNotMatch(render('another'), /Recently Viewed|hikaru/);
});
