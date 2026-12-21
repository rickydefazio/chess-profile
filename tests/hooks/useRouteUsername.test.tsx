import { render, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, test, vi } from 'vitest';
import useRouteUsername from '@/hooks/useRouteUsername';
import Home from '@/pages/index';
import History from '@/pages/history';
import Compare from '@/pages/compare';
import { deferredFetch } from '../helpers/deferredFetch';
import { profile } from '../fixtures/profile';
import { createRouter } from '../fixtures/router';

let router: ReturnType<typeof createRouter>;
vi.mock('next/router', () => ({ useRouter: () => router }));
vi.mock('next/head', () => ({
  default: ({ children }: { children: ReactNode }) => children
}));
vi.mock('@/features/overview/components/PlayerOverview', () => ({
  default: () => null
}));
vi.mock('@/features/history/components/ArchiveView', () => ({
  default: () => null
}));
vi.mock('@/features/compare/components/Matchup', () => ({
  default: () => null
}));

beforeEach(() => {
  router = createRouter();
});

test('the route username waits for readiness and follows client navigation', () => {
  router = createRouter('/?username=Example');
  router.isReady = false;
  const { result, rerender } = renderHook(useRouteUsername);
  expect(result.current).toBeNull();
  router.isReady = true;
  rerender();
  expect(result.current).toBe('example');
  router = createRouter('/?username=Other');
  rerender();
  expect(result.current).toBe('other');
  router = createRouter();
  rerender();
  expect(result.current).toBe('');
});

function checkInitialTitle(Page: typeof Home, title: string) {
  expect(renderToStaticMarkup(<Page />)).toContain(
    '<title>' + title + '</title>'
  );
  router.isReady = false;
  const view = render(<Page />);
  expect(document.title).toBe(title);
  router.isReady = true;
  view.rerender(<Page />);
  expect(document.title).toBe(title);

  return view;
}

test('Overview sets default title on landing/not-found and player title when viewing a profile', async () => {
  const { reply } = deferredFetch();
  const { rerender } = checkInitialTitle(Home, 'Chess Profile');
  router = createRouter('/?username=rdefazio');
  rerender(<Home />);
  expect(document.title).toBe('rdefazio · Overview | Chess Profile');
  await reply(0, profile('RDeFazio'));
  expect(document.title).toBe('RDeFazio · Overview | Chess Profile');
  router = createRouter('/?username=missing');
  rerender(<Home />);
  await reply(1, { message: 'Player not found' }, 404);
  expect(document.title).toBe('Chess Profile');
});

test('History sets section title by default and player title when a username is present', () => {
  router = createRouter('/history');
  const { rerender } = checkInitialTitle(History, 'History | Chess Profile');
  router = createRouter('/history?username=rdefazio');
  rerender(<History />);
  expect(document.title).toBe('rdefazio · History | Chess Profile');
});

test('Compare sets section title, single-player title, and matchup title', () => {
  deferredFetch();
  router = createRouter('/compare');
  const { rerender } = checkInitialTitle(Compare, 'Compare | Chess Profile');

  for (const [query, subject] of [
    ['username=rdefazio', 'rdefazio'],
    ['opponent=hikaru', 'hikaru'],
    ['username=rdefazio&opponent=hikaru', 'rdefazio vs hikaru'],
    ['username=rdefazio&opponent=rdefazio', 'rdefazio']
  ]) {
    router = createRouter('/compare?' + query);
    rerender(<Compare />);
    expect(document.title).toBe(subject + ' · Compare | Chess Profile');
  }
});
