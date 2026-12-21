import { act, renderHook } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import calculateRecent from '@/domain/performance';
import useRecentPerformance from '@/features/overview/hooks/useRecentPerformance';
import { deferredFetch } from '../../helpers/deferredFetch';

const asOf = Date.UTC(2026, 0, 5, 12) / 1000;
const joined = Date.UTC(2023, 5, 1) / 1000;
const preload = '/api/performance?username=example&saved=1&v=3';

test('receiving the profile leaves an in-flight performance request alone', () => {
  const { requests } = deferredFetch();
  const { rerender } = renderHook(
    (ready: boolean) =>
      useRecentPerformance(
        { username: 'example', joined: ready ? joined : undefined },
        ready
      ),
    { initialProps: false }
  );
  rerender(true);
  expect(requests).toHaveLength(1);
  expect(requests[0].signal?.aborted).toBe(false);
});

test('profile preloading and retries share saved pages across mode changes', async () => {
  const summary = calculateRecent([], 'example', asOf);
  const { requests, reply } = deferredFetch();
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  const initialProps: { joined?: number; showAllTime: boolean } = {
    showAllTime: false
  };
  const { result, rerender, unmount } = renderHook(
    ({ joined, showAllTime }) =>
      useRecentPerformance({ username: 'Example', joined }, showAllTime),
    { initialProps }
  );
  await reply(0, {
    ...summary,
    saved: [{ before: '2024-01', ratings: summary.ratings }]
  });
  rerender({ showAllTime: true });
  expect(result.current.data?.history).toStrictEqual([]);
  rerender({ joined, showAllTime: false });
  expect(result.current.data?.history.map(page => page.before)).toStrictEqual([
    '2025-01',
    '2024-01'
  ]);
  expect(requests.map(request => request.url)).toStrictEqual([preload]);

  rerender({ joined, showAllTime: true });
  expect(result.current.loadingOlder).toBe(true);
  await reply(1, { chess_rapid: [] });
  expect(result.current.error).toBe(true);
  expect(errors).toHaveBeenCalledWith(new Error('Invalid rating history'));
  errors.mockRestore();
  act(() => result.current.retry());
  await reply(2, summary.ratings);
  const ready = result.current;
  expect(ready.loadingOlder).toBe(false);
  expect(ready.data?.history.every(page => page.ratings)).toBe(true);
  rerender({ joined, showAllTime: false });
  rerender({ joined, showAllTime: true });
  expect(result.current.data).toBe(ready.data);
  expect(requests.slice(1).map(request => request.url)).toStrictEqual(
    Array(2).fill('/api/performance?username=example&before=2025-01&v=2')
  );
  unmount();

  // An older account with no older games needs no historical chart requests.
  const recentOnly = renderHook(() =>
    useRecentPerformance({ username: 'Example', joined }, true)
  );
  await reply(3, { ...summary, saved: [], hasOlderArchives: false });
  expect(recentOnly.result.current.data?.history).toStrictEqual([]);
  expect(recentOnly.result.current.loadingOlder).toBe(false);
  expect(requests.slice(3).map(request => request.url)).toStrictEqual([
    preload
  ]);
});

test('Overview skips Puzzles, retries a gateway failure once, and reuses the verified result', async () => {
  const summary = calculateRecent(
    [
      {
        white: { username: 'Example', result: 'win' },
        black: { username: 'Opponent', result: 'resigned' },
        endTime: asOf - 86400,
        mode: 'chess_rapid',
        rules: 'chess',
        rated: true
      }
    ],
    'example',
    asOf
  );
  const { requests, reply } = deferredFetch();
  const { result, rerender } = renderHook(
    (enabled: boolean) =>
      useRecentPerformance({ username: 'example' }, false, enabled),
    { initialProps: false }
  );
  expect(requests).toHaveLength(0);
  rerender(true);
  await reply(0, null, 504);
  await reply(1, summary);
  rerender(false);
  rerender(true);
  expect(result.current.data?.winStreaks.chess_rapid.current).toBe(1);
  expect(requests.map(request => request.url)).toStrictEqual([
    preload,
    preload + '&recover=1'
  ]);
});

test.each([
  [429, 1],
  [404, 1],
  [502, 2],
  [503, 2]
])('performance HTTP %i stops after %i requests', async (status, expected) => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { requests, reply } = deferredFetch();
  const { result } = renderHook(() =>
    useRecentPerformance({ username: 'example' }, false)
  );

  for (let i = 0; i < expected; i++) await reply(i, null, status);

  expect(result.current.error).toBe(true);
  expect(result.current.data).toBeUndefined();
  expect(requests).toHaveLength(expected);
  expect(errors).toHaveBeenCalledWith(new Error('Unable to load game history'));
});
