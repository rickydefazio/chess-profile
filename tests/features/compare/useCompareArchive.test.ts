import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { archiveMonths } from '@/features/compare/games';
import useCompareArchive, {
  createArchiveLoader
} from '@/features/compare/hooks/useCompareArchive';
import type { Period } from '@/features/compare/periods';
import { compactGame } from '@/server/chesscom/gameDetails';
import { archiveGames } from '@/server/services/history';
import { deferredFetch } from '../../helpers/deferredFetch';
import { now, novemberGames, player } from '../../fixtures/compare';

const games = archiveGames(
  novemberGames.map(compactGame),
  player.username,
  '2026-11',
  now
);

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(now * 1000);
});

test('longer periods reuse prior months and evict least recently used months after 32', async () => {
  const calls: string[] = [];
  const spring = {
    ...games[0],
    id: 'spring',
    timestamp: Date.UTC(2026, 3, 3) / 1000
  };
  vi.stubGlobal('fetch', async (url: string) => {
    calls.push(url);
    const month = new URL(url, 'https://example.org').searchParams.get('month');

    return Response.json({ games: month === '2026-04' ? [spring] : [] });
  });
  const load = createArchiveLoader();
  const { signal } = new AbortController();

  for (const [period, total] of [
    [90, 4],
    [30, 4],
    ['6m', 7],
    ['1y', 13],
    ['6m', 13]
  ] as const) {
    const result = await load('example', period, signal);
    expect(result).toStrictEqual({ games: period === '1y' ? [spring] : [] });
    expect(calls).toHaveLength(total);
  }

  expect(calls).toStrictEqual(
    archiveMonths(now, '1y').map(
      month => '/api/history?username=example&month=' + month + '&v=2'
    )
  );
  await load('other', '1y', signal);
  await load('example', 90, signal);
  await load('third', '6m', signal);
  expect(calls).toHaveLength(33);
  await load('example', 90, signal);
  expect(calls).toHaveLength(33);
  await load('example', '1y', signal);
  expect(calls).toHaveLength(34);
});

test('archive requests are serial, stop on failure and retry only missing months', async () => {
  const { requests, reply } = deferredFetch();
  const load = createArchiveLoader();
  const initialProps: { username: string; period: Period } = {
    username: 'example',
    period: 90
  };
  const { result, rerender } = renderHook(
    ({ username, period }) => useCompareArchive(username, period, load),
    { initialProps, reactStrictMode: true }
  );

  // The hook defers the first request past Strict Mode's setup/cleanup cycle.
  await waitFor(() => expect(requests).toHaveLength(1));

  for (let i = 0; i < 4; i++) {
    expect(requests).toHaveLength(i + 1);
    await reply(i, { games: i === 1 ? games : [] });
  }

  expect(result.current.games).toStrictEqual(games);
  rerender({ username: 'example', period: '1y' });
  expect(result.current.games).toBeUndefined();
  await waitFor(() => expect(requests).toHaveLength(5));
  await reply(4, { error: 'Unavailable' }, 502);
  expect(requests).toHaveLength(5);
  expect(result.current.games).toBeUndefined();
  expect(result.current.error).toMatch(/2026-08/);

  await act(async () => result.current.retry());
  expect(result.current.error).toBeUndefined();
  expect(requests).toHaveLength(6);
  expect(requests[5].url).toBe(requests[4].url);
  await reply(5, { games: [] });
  expect(requests).toHaveLength(7);
  rerender({ username: 'example', period: 30 });
  expect(requests[6].signal?.aborted).toBe(true);
  await reply(6, { games: [] });
  expect(result.current.games).toStrictEqual([games[0]]);
  rerender({ username: 'other', period: 90 });
  expect(result.current.games).toBeUndefined();
  await waitFor(() => expect(requests).toHaveLength(8));
  rerender(initialProps);
  expect(requests[7].signal?.aborted).toBe(true);
  await reply(7, { games: [] });
  expect(result.current.games).toStrictEqual(games);
  expect(requests).toHaveLength(8);
});
