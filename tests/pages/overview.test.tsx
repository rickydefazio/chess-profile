// @vitest-environment-options {"url": "https://chess.example/"}
import { act, fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, test, vi } from 'vitest';
import CopyLinkButton from '@/components/CopyLinkButton';
import UsernameSearch from '@/components/UsernameSearch';
import * as profiles from '@/hooks/usePlayerProfile';
import * as performance from '@/features/overview/hooks/useRecentPerformance';
import Home from '@/pages/index';
import { deferredFetch } from '../helpers/deferredFetch';
import { profile } from '../fixtures/profile';
import { createRouter } from '../fixtures/router';

let router: ReturnType<typeof createRouter>;
vi.mock('next/router', () => ({ useRouter: () => router }));
vi.mock('next/image', () => ({ default: () => null }));

beforeEach(() => {
  router = createRouter();
});

test('Overview keeps the landing page hidden until the router is ready', () => {
  const initial = renderToStaticMarkup(<Home />);
  expect(initial).toMatch(/aria-busy="true"/);
  expect(initial).not.toMatch(/Explore any|role="search"/);
  router.isReady = false;
  const { container } = render(<Home />);
  expect(container.innerHTML).toBe(initial);
});

test('a profile URL shows the Overview loading state before the fetch starts', () => {
  router = createRouter('/?username=Example');
  let html: string | undefined;
  vi.stubGlobal('fetch', () => {
    html ??= document.body.innerHTML;

    return new Promise(() => {});
  });
  render(<Home />);
  expect(html).toMatch(/Player Overview/);
  expect(html).toMatch(/value="example"/);
  expect(html).toMatch(/aria-label="Loading profile"/);
  expect(html).toMatch(
    /data-slot="skeleton".*Rating.*Win Streak.*Games.*Win Rate.*Rating History.*Performance/
  );
  expect(html).not.toMatch(/Explore any|role="progressbar"/);
});

test('a ready route without a username shows the landing search', () => {
  const { container } = render(<Home />);
  expect(container.innerHTML).toMatch(/Explore any/);
  expect(container.innerHTML).toMatch(/role="search"/);
  expect(container.innerHTML).not.toMatch(
    /Player Overview|Loading profile|data-slot="skeleton"/
  );
});

test('Overview starts both requests before either resolves and cancels them on unmount', () => {
  for (const [path, urls] of [
    ['/', []],
    ['/?username=Example&mode=puzzles', ['/api/profile?username=example']],
    [
      '/?username=Example',
      [
        // React runs the child dashboard effect before the parent profile effect.
        '/api/performance?username=example&saved=1&v=3',
        '/api/profile?username=example'
      ]
    ]
  ] as const) {
    router = createRouter(path);
    const { requests } = deferredFetch();
    const { unmount } = render(<Home />);
    expect(requests.map(request => request.url)).toStrictEqual(urls);
    expect(requests.every(request => request.signal?.aborted === false)).toBe(
      true
    );
    unmount();
    expect(requests.every(request => request.signal?.aborted)).toBe(true);
  }
});

test('Overview discards speculative games only when the resolved player changes', () => {
  router = createRouter('/?username=example&mode=blitz&period=30');
  const { requests } = deferredFetch();
  const recent = vi.spyOn(performance, 'default');
  const base = { attempt: 0, retry: vi.fn() };
  const lookup = vi
    .spyOn(profiles, 'default')
    .mockReturnValue({ ...base, status: 'loading' });
  const { rerender } = render(<Home />);
  const pending = requests[0].signal;
  lookup.mockReturnValue({
    ...base,
    status: 'success',
    player: profile('EXAMPLE')
  });
  rerender(<Home />);
  expect(requests).toHaveLength(1);
  expect(pending?.aborted).toBe(false);

  lookup.mockReturnValue({
    ...base,
    status: 'success',
    player: profile('NewName')
  });
  rerender(<Home />);
  expect(pending?.aborted).toBe(true);
  expect(requests).toHaveLength(2);
  expect(recent.mock.calls.map(([player]) => player.username)).toStrictEqual([
    'example',
    'example',
    'newname'
  ]);
  expect(router.replace).not.toHaveBeenCalled();
});

test('CopyLinkButton copies the full URL including mode and period query params', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  render(<CopyLinkButton href='/?username=example&mode=blitz&period=30' />);
  await act(async () => {
    fireEvent.click(screen.getByText('Copy Link'));
  });
  expect(writeText.mock.calls).toStrictEqual([
    ['https://chess.example/?username=example&mode=blitz&period=30']
  ]);
});

test('switching players clears Overview filters but keeps History filters', () => {
  const push = vi.fn();
  vi.spyOn(window.Storage.prototype, 'setItem').mockImplementation(() => {});
  const search = () => (
    <UsernameSearch
      selectedUsername='first'
      compact
    />
  );
  router = createRouter('/?username=first&mode=bullet&period=7');
  router.push = push;
  const { rerender } = render(search());
  fireEvent.change(screen.getByRole('searchbox'), {
    target: { value: 'Second' }
  });
  fireEvent.submit(screen.getByRole('search'));
  expect(push.mock.lastCall?.[0].query).toStrictEqual({ username: 'second' });

  router = createRouter('/history?username=first&mode=rapid');
  router.push = push;
  rerender(search());
  fireEvent.submit(screen.getByRole('search'));
  expect(push.mock.lastCall?.[0].query).toStrictEqual({
    username: 'second',
    mode: 'rapid'
  });
});
