import { act, renderHook } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import usePlayerSelection from '@/features/compare/hooks/usePlayerSelection';
import type {
  ComparePlayer,
  ProfileLoader
} from '@/features/compare/hooks/useCompareProfile';
import {
  duplicateError,
  parseCompareSelection
} from '@/features/compare/routing';
import type { PlayerData } from '@/types/domain';
import { profile } from '../../fixtures/profile';

function player(name: string): ComparePlayer {
  return {
    name,
    avatar: undefined,
    stats: undefined,
    rating: undefined,
    error: false,
    loading: false,
    retry: vi.fn()
  };
}

function renderEditor(lookup: ProfileLoader) {
  const confirm = vi.fn();
  const first = player('Example');
  const second = player('');
  const { result, rerender } = renderHook(
    (mode: string) =>
      usePlayerSelection({
        selection: parseCompareSelection({ username: 'example', mode }),
        first,
        second,
        lookup,
        confirm
      }),
    { initialProps: 'rapid' }
  );

  return { result, rerender, confirm };
}

test('the editor rejects duplicate input and aliases, and a failed selection can be retried', async () => {
  let failed = false;
  const lookup = vi.fn(async (name: string) => {
    if (name === 'rival' && !failed) {
      failed = true;

      throw new Error('unavailable');
    }

    return profile(name === 'alias' ? 'Example' : name);
  });
  const { result, confirm } = renderEditor(lookup);
  await act(() => result.current.choose('@EXAMPLE'));
  expect(result.current.problem).toBe(duplicateError);
  expect(lookup).not.toHaveBeenCalled();
  await act(() => result.current.choose('alias'));
  expect(result.current.problem).toBe(duplicateError);
  await act(() => result.current.choose('Rival'));
  expect(result.current.problem).toMatch(/try again/i);
  expect(result.current.busy).toBe(false);
  expect(confirm).not.toHaveBeenCalled();

  await act(() => result.current.choose(result.current.draft));
  expect(confirm.mock.calls[0]).toStrictEqual([
    { username: 'example', opponent: 'rival', mode: 'chess_rapid' },
    'opponent'
  ]);
});

test('the editor ignores cancelled lookups and confirms with the latest format', async () => {
  const pending = Promise.withResolvers<PlayerData>();
  const { result, rerender, confirm } = renderEditor(async name =>
    name === 'example' ? profile(name) : pending.promise
  );

  // Commit the busy state without awaiting the still-pending lookup.
  function startLookup(name: string) {
    let request: Promise<void>;
    act(() => {
      request = result.current.choose(name);
    });

    return request!;
  }

  const cancelled = startLookup('old');
  expect(result.current.busy).toBe(true);
  act(() => result.current.cancel());
  expect(result.current.draft).toBe('');
  const current = startLookup('rival');
  rerender('blitz');
  await act(async () => {
    pending.resolve(profile('Rival'));
    await Promise.all([cancelled, current]);
  });
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(confirm.mock.calls[0]).toStrictEqual([
    { username: 'example', opponent: 'rival', mode: 'chess_blitz' },
    'opponent'
  ]);
});
