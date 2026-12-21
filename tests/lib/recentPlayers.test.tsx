import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import UsernameSearch from '@/components/UsernameSearch';
import {
  clearRecentPlayers,
  readRecentPlayers,
  rememberPlayer,
  removeRecentPlayer
} from '@/lib/storage/recentPlayers';
import { createRouter } from '../fixtures/router';

const router = createRouter();
vi.mock('next/router', () => ({ useRouter: () => router }));
const key = 'chess-profile:recent-players';
const storage = window.localStorage;
afterEach(() => storage.clear());

test('searches keep the five most recent distinct players in order', () => {
  for (const player of ['a', 'b', 'c', 'd', 'e', 'b', 'f']) {
    rememberPlayer(player);
  }

  const expected = ['f', 'b', 'e', 'd', 'c'];
  expect(JSON.parse(localStorage.getItem(key) ?? 'null')).toStrictEqual(
    expected
  );
  expect(readRecentPlayers()).toStrictEqual(expected);
});

test('removing a player preserves order and clearing only removes recent players', () => {
  localStorage.setItem('other', 'keep');

  for (const player of ['a', 'b', 'c']) rememberPlayer(player);

  expect(removeRecentPlayer('b')).toStrictEqual(['c', 'a']);
  expect(readRecentPlayers()).toStrictEqual(['c', 'a']);
  expect(clearRecentPlayers()).toStrictEqual([]);
  expect(readRecentPlayers()).toStrictEqual([]);
  expect(Object.entries(localStorage)).toStrictEqual([['other', 'keep']]);

  rememberPlayer('a');
  expect(removeRecentPlayer('a')).toStrictEqual([]);
  expect(Object.entries(localStorage)).toStrictEqual([['other', 'keep']]);
});

test('invalid or blocked storage does not prevent searching', () => {
  rememberPlayer('first');
  localStorage.setItem(key, '{');
  expect(readRecentPlayers()).toStrictEqual([]);
  rememberPlayer('next');
  expect(readRecentPlayers()).toStrictEqual(['next']);
  localStorage.setItem(key, JSON.stringify([null, ' ', 'Next', 1, 'next']));
  expect(readRecentPlayers()).toStrictEqual(['next']);

  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new Error('Storage blocked');
  });

  expect(readRecentPlayers()).toStrictEqual([]);
  expect(() => rememberPlayer('another')).not.toThrow();
  expect(() => removeRecentPlayer('another')).not.toThrow();
  expect(() => clearRecentPlayers()).not.toThrow();
});

test('recent chips appear only on empty searches with saved players', () => {
  const { unmount } = render(
    <UsernameSearch
      selectedUsername=''
      compact={false}
    />
  );
  expect(screen.queryByText('Recently Viewed')).toBeNull();
  unmount();
  rememberPlayer('hikaru');
  const { rerender } = render(
    <UsernameSearch
      selectedUsername=''
      compact={false}
    />
  );
  expect(screen.getByRole('group', { name: 'Recently Viewed' })).toBeDefined();
  expect(screen.getByRole('button', { name: 'Clear All' })).toBeDefined();
  expect(
    screen.getByRole('button', { name: 'Remove hikaru From Recently Viewed' })
      .title
  ).toBe('Remove hikaru From Recently Viewed');
  fireEvent.click(screen.getByTitle('@hikaru'));
  expect(router.push.mock.lastCall?.[0]).toMatchObject({
    query: { username: 'hikaru' }
  });

  for (const compact of [true, false]) {
    rerender(
      <UsernameSearch
        selectedUsername='another'
        compact={compact}
      />
    );
    expect(screen.queryByText(/Recently Viewed|hikaru/)).toBeNull();
  }
});

test('removing a chip and clearing the list update the saved players', () => {
  rememberPlayer('first');
  rememberPlayer('second');
  render(
    <UsernameSearch
      selectedUsername=''
      compact={false}
    />
  );
  fireEvent.click(
    screen.getByRole('button', { name: 'Remove first From Recently Viewed' })
  );
  expect(screen.queryByTitle('@first')).toBeNull();
  expect(readRecentPlayers()).toStrictEqual(['second']);
  fireEvent.click(screen.getByRole('button', { name: 'Clear All' }));
  expect(screen.queryByText('Recently Viewed')).toBeNull();
  expect(readRecentPlayers()).toStrictEqual([]);
});
