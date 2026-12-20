import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import useGameArchive from '@/features/history/hooks/useGameArchive';
import { baseGame } from './fixtures/historyGame';

afterEach(cleanup);

function renderArchive(month: string | null = '2026-11') {
  const requests: {
    url: string;
    signal: AbortSignal;
    resolve: (response: Response) => void;
  }[] = [];

  // Allow aborted requests to finish so stale responses still exercise the hook.
  vi.stubGlobal('fetch', (url: string, { signal }: { signal: AbortSignal }) => {
    const { promise, resolve } = Promise.withResolvers<Response>();
    requests.push({ url, signal, resolve });

    return promise;
  });

  async function reply(index: number, body: unknown, status = 200) {
    await act(async () => {
      requests[index].resolve(Response.json(body, { status }));
    });
  }

  const hook = renderHook(
    ({ username, month }) => useGameArchive(username, month),
    { initialProps: { username: 'example', month } }
  );

  return { ...hook, requests, reply };
}

test('month and player changes cancel stale requests and ignore out-of-order results', async () => {
  const { requests, result, rerender, reply } = renderArchive();
  expect(result.current.games).toBeUndefined();
  expect(requests[0].url).toBe(
    '/api/history?username=example&month=2026-11&v=2'
  );

  rerender({ username: 'example', month: '2026-10' });
  expect(requests[0].signal.aborted).toBe(true);
  rerender({ username: 'other', month: '2026-10' });
  expect(requests[1].signal.aborted).toBe(true);

  await reply(2, { games: [baseGame] });
  await reply(1, { games: [] });
  await reply(0, { error: 'stale' }, 502);
  rerender({ username: 'other', month: '2026-10' });
  expect(result.current.games).toStrictEqual([baseGame]);
  expect(requests).toHaveLength(3);

  rerender({ username: 'next', month: '2026-10' });
  expect(result.current.games).toBeUndefined();
  await reply(3, { games: [baseGame] });
  rerender({ username: 'next', month: '2026-09' });
  expect(result.current.games).toBeUndefined();
});

test('retry clears the error and starts a new request for the same archive', async () => {
  const { requests, result, reply } = renderArchive();
  await reply(0, { error: 'Unavailable' }, 502);
  expect(result.current.error).toBe('Unavailable');

  act(() => result.current.retry());
  expect(result.current.error).toBeUndefined();
  expect(requests[1].url).toBe(requests[0].url);
  await reply(1, { games: [] });
  expect(result.current.games).toStrictEqual([]);
  expect(requests).toHaveLength(2);
});

test('malformed success responses show a retryable error instead of loading forever', async () => {
  const { result, reply } = renderArchive();
  await reply(0, { games: null });
  expect(result.current.error).toMatch(/try again/i);
});

test('a missing month skips the request and unmount aborts a pending archive', () => {
  const { requests, rerender, unmount } = renderArchive(null);
  expect(requests).toHaveLength(0);

  rerender({ username: 'example', month: '2026-11' });
  expect(requests[0].signal.aborted).toBe(false);
  unmount();
  expect(requests[0].signal.aborted).toBe(true);
});
