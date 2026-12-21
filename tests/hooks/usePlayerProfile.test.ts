import { act, renderHook } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import useCompareProfile, {
  createProfileLoader
} from '@/features/compare/hooks/useCompareProfile';
import usePlayerProfile from '@/hooks/usePlayerProfile';
import { deferredFetch } from '../helpers/deferredFetch';
import { profile } from '../fixtures/profile';

test('rapid player changes cancel the previous profile and keep only the latest', async () => {
  const { requests, reply } = deferredFetch();
  const { result, rerender } = renderHook(
    (username: string) => usePlayerProfile(username),
    { initialProps: '' }
  );

  expect(result.current.status).toBe('idle');
  expect(requests).toHaveLength(0);

  rerender('alpha');
  expect(result.current.status).toBe('loading');
  expect(requests[0].url).toBe('/api/profile?username=alpha');
  expect(requests[0].signal?.aborted).toBe(false);

  rerender('beta');
  expect(result.current.status).toBe('loading');
  expect(requests[0].signal?.aborted).toBe(true);
  expect(requests[1].url).toBe('/api/profile?username=beta');
  await reply(0, profile('Alpha', 1100));
  expect(result.current.status).toBe('loading');

  rerender('gamma');
  expect(requests[1].signal?.aborted).toBe(true);
  await reply(1, profile('Beta', 1200));
  await reply(2, profile('Gamma', 1300));
  expect(result.current).toMatchObject({
    status: 'success',
    player: { profile: { username: 'Gamma' } },
    attempt: 0
  });
  expect(requests).toHaveLength(3);

  rerender('');
  expect(result.current.status).toBe('idle');
});

test('a failed profile shows the server message and retry replaces it', async () => {
  const { requests, reply } = deferredFetch();
  const { result } = renderHook(() => usePlayerProfile('missing'));
  await reply(0, { code: 'NOT_FOUND', message: 'Player not found' }, 404);
  expect(result.current).toMatchObject({
    status: 'error',
    message: 'Player not found'
  });

  act(() => result.current.retry());
  expect(result.current).toMatchObject({ status: 'loading', attempt: 1 });
  expect(requests).toHaveLength(2);
  await reply(1, profile('Missing', 1400));
  expect(result.current).toMatchObject({
    status: 'success',
    player: { profile: { username: 'Missing' } }
  });
});

function renderPair() {
  const lookup = createProfileLoader();
  const renderPlayer = () =>
    renderHook(
      (username: string) => useCompareProfile(username, 'chess_rapid', lookup),
      { initialProps: 'example' }
    );

  return { first: renderPlayer(), second: renderPlayer() };
}

test('Compare reuses one lookup and drops a profile after the player changes', async () => {
  const { requests, reply } = deferredFetch();
  const { first, second } = renderPair();
  expect(first.result.current.loading).toBe(true);
  expect(second.result.current.loading).toBe(true);
  expect(requests).toHaveLength(1);
  expect(requests[0].url).toBe('/api/profile?username=example');
  expect(requests[0].signal).toBeUndefined();

  await reply(0, profile('Example', 1600));
  expect(first.result.current).toMatchObject({
    loading: false,
    error: false,
    name: 'Example',
    rating: 1600
  });
  expect(second.result.current.rating).toBe(1600);
  expect(requests).toHaveLength(1);

  first.rerender('other');
  expect(first.result.current).toMatchObject({
    loading: true,
    name: 'other',
    rating: undefined
  });
  expect(requests).toHaveLength(2);
  expect(requests[0].signal).toBeUndefined();
  await reply(1, profile('Other', 1510));
  expect(first.result.current).toMatchObject({ name: 'Other', rating: 1510 });
  expect(second.result.current.name).toBe('Example');
});

test('a retried Compare lookup is shared with the other player', async () => {
  const { requests, reply } = deferredFetch();
  const { first, second } = renderPair();
  await reply(0, { message: 'Unavailable' }, 503);
  expect(first.result.current.error).toBe(true);
  expect(second.result.current.error).toBe(true);

  act(() => first.result.current.retry());
  expect(first.result.current.loading).toBe(true);
  expect(requests).toHaveLength(2);
  await reply(1, profile('Example', 1600));
  expect(first.result.current.rating).toBe(1600);

  await act(async () => second.result.current.retry());
  expect(second.result.current.rating).toBe(1600);
  expect(requests).toHaveLength(2);
});

test('in-flight and resolved profiles are reused, failed lookups can retry', async () => {
  const unrated = profile('Example');
  unrated.stats = {
    calculatedStats: {
      bestRating: null,
      records: { wins: 0, losses: 0, draws: 0 }
    }
  };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({}, { status: 400 }))
    .mockResolvedValueOnce(Response.json(unrated));
  vi.stubGlobal('fetch', fetch);
  const lookup = createProfileLoader();
  await expect(lookup('example')).rejects.toThrow();
  const second = lookup('example');
  expect(lookup('example')).toBe(second);
  await second;
  expect(lookup('example')).toBe(second);
  expect(fetch.mock.calls.map(([url]) => url)).toStrictEqual(
    Array(2).fill('/api/profile?username=example')
  );
});
