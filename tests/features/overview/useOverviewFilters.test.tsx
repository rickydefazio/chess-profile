import {
  fireEvent,
  render,
  renderHook,
  screen,
  within
} from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import calculateRecent from '@/domain/performance';
import calculateStats from '@/domain/statistics';
import PlayerOverview from '@/features/overview/components/PlayerOverview';
import useOverviewFilters from '@/features/overview/hooks/useOverviewFilters';
import useRecentPerformance from '@/features/overview/hooks/useRecentPerformance';
import type { PlayerData, PlayerPerformance } from '@/types/domain';
import { profile } from '../../fixtures/profile';
import { createRouter } from '../../fixtures/router';

let router: ReturnType<typeof createRouter>;
vi.mock('next/router', () => ({ useRouter: () => router }));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('next/dynamic', () => ({
  default:
    () =>
    ({ mode, period }: { mode: string; period: string }) => (
      <output aria-label='Chart'>
        {mode}/{period}
      </output>
    )
}));
vi.mock('@/components/CopyLinkButton', () => ({
  default: ({ href }: { href: string }) => <a href={href}>Copy Link</a>
}));
vi.mock('@/features/overview/hooks/useRecentPerformance', () => ({
  default: vi.fn()
}));

const performanceHook = vi.mocked(useRecentPerformance);
const shareUrl = () => screen.getByText('Copy Link').getAttribute('href');
const format = () => within(screen.getByLabelText('Game Format'));
const period = () => screen.getByLabelText<HTMLSelectElement>('Time Period');
const summary = (): PlayerPerformance => ({
  ...calculateRecent([], 'example', Date.UTC(2026, 11, 25) / 1000),
  history: []
});

function renderCard(player: PlayerData) {
  const { rerender } = render(
    <PlayerOverview
      username='example'
      player={player}
    />
  );

  return (next?: PlayerData) =>
    rerender(
      <PlayerOverview
        username='example'
        player={next}
      />
    );
}

beforeEach(() => {
  router = createRouter('/?username=example');
  performanceHook.mockReset().mockReturnValue({
    data: undefined,
    loadingOlder: false,
    error: false,
    retry: vi.fn()
  });
});

test('direct links and browser history restore pinned filters without pushing new entries', () => {
  const player = profile('Renamed');
  player.stats.calculatedStats.bestRating = {
    type: 'chess_blitz',
    rating: 1600
  };
  const routes = [
    ['mode=puzzles', 'puzzles', 'all'],
    ['period=30', 'all', '30'],
    ['mode=bullet', 'chess_bullet', 'all'],
    ['mode=rapid&period=7', 'chess_rapid', '7'],
    ['mode=bullet', 'chess_bullet', 'all'],
    ['period=30', 'all', '30'],
    ['mode=bullet', 'chess_bullet', 'all']
  ] as const;
  router.navigate('/?username=example&mode=puzzles');
  const { result, rerender } = renderHook(() =>
    useOverviewFilters('renamed', player)
  );

  for (const [params, mode, selectedPeriod] of routes) {
    router.navigate('/?username=example&' + params);
    rerender();
    const view = result.current;
    expect(view.selectedMode).toBe(mode);
    expect(view.selectedPeriod).toBe(selectedPeriod);
    expect(view.shareUrl).toBe('/?username=renamed&' + params);
    view.selectMode(mode);
    view.selectPeriod('invalid');
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  }
});

test('new lookups resolve the top format and wait for its own year of games', () => {
  const empty = { record: { win: 0, draw: 0, loss: 0 } };
  const played = { record: { win: 0, draw: 1, loss: 0 } };
  const year = { chess_rapid: played, chess_blitz: empty };
  let data: PlayerPerformance | undefined;
  let loadOlder = false;
  performanceHook.mockImplementation((_, backfill) => {
    loadOlder =
      typeof backfill === 'function' ? !!data && backfill(data) : backfill;

    return { data, loadingOlder: loadOlder, error: !data, retry: vi.fn() };
  });
  const player = profile('example');
  const stats = {
    chess_rapid: { ...played, last: { rating: 1400 } },
    chess_blitz: { ...played, last: { rating: 1600 } }
  };
  player.stats = { ...stats, calculatedStats: calculateStats(stats) };
  const rerender = renderCard(player);
  expect(router.asPath).toBe('/?username=example');
  expect(shareUrl()).toBe('/?username=example');
  data = summary();
  data.periods['365'] = year;
  rerender();
  expect(screen.getByLabelText('Loading profile')).toBeDefined();
  expect(router.asPath).toBe('/?username=example');
  expect(loadOlder).toBe(false);
  rerender(player);
  expect(router.asPath).toBe('/?username=example&mode=blitz');
  expect(shareUrl()).toBe('/?username=example&mode=blitz');
  expect(loadOlder).toBe(true);

  router.query = { username: 'example', mode: 'blitz', period: '365' };
  rerender(player);
  expect(router.asPath).toBe('/?username=example&mode=blitz&period=365');
  expect(loadOlder).toBe(false);

  router = createRouter('/?username=example');
  year.chess_blitz = played;
  rerender(player);
  expect(router.asPath).toBe('/?username=example&mode=blitz&period=365');
  expect(loadOlder).toBe(false);

  player.stats.calculatedStats.bestRating = null;
  // A fresh automatic lookup still has no pinned query.
  router = createRouter('/?username=example');
  rerender(player);
  expect(router.asPath).toBe('/?username=example&period=365');
  year.chess_rapid = year.chess_blitz = empty;
  router = createRouter('/?username=example');
  rerender(player);
  expect(router.asPath).toBe('/?username=example&mode=all');
  expect(loadOlder).toBe(false);
});

test('PlayerOverview syncs mode and period to the URL and passes the share URL to Copy Link', () => {
  router = createRouter('/?username=Example&mode=blitz&period=30');
  const data = summary();
  data.periods['30'] = {
    chess_blitz: { record: { win: 5, draw: 1, loss: 4 } }
  };
  performanceHook.mockReturnValue({
    data,
    loadingOlder: false,
    error: false,
    retry: vi.fn()
  });
  const player = profile('Example');
  player.stats.chess_blitz = {
    last: { rating: 1500 },
    record: { win: 10, draw: 2, loss: 8 }
  };
  const rerender = renderCard(player);
  expect(shareUrl()).toBe('/?username=example&mode=blitz&period=30');
  expect(format().getByText('Blitz').getAttribute('data-state')).toBe('on');
  expect(period().value).toBe('30');
  const options = { shallow: true, scroll: false };
  expect(router.replace.mock.calls).toStrictEqual([
    ['/?username=example&mode=blitz&period=30', undefined, options]
  ]);

  fireEvent.change(period(), { target: { value: '90' } });
  expect(router.push).toHaveBeenLastCalledWith(
    '/?username=example&mode=blitz&period=90',
    undefined,
    options
  );
  rerender(player);
  expect(shareUrl()).toBe('/?username=example&mode=blitz&period=90');
  fireEvent.click(format().getByText('Puzzles'));
  expect(router.push.mock.lastCall?.[0]).toBe(
    '/?username=example&mode=puzzles'
  );
  rerender(player);
  expect(shareUrl()).toBe('/?username=example&mode=puzzles');

  fireEvent.click(format().getByText('Rapid'));
  expect(router.push.mock.lastCall?.[0]).toBe(
    '/?username=example&mode=rapid&period=90'
  );
  rerender(player);
  expect(period().value).toBe('90');
});

test('rating and streak are static mode-specific values independent of the period', () => {
  router = createRouter('/?username=example&mode=all');
  const data = summary();
  data.winStreaks = {
    chess_rapid: { current: 3, since: Date.UTC(2026, 11, 5) / 1000 },
    chess_blitz: { current: 1, since: Date.UTC(2026, 11, 21) / 1000 },
    chess_bullet: { current: 0, since: null }
  };
  data.periods['7'] = { chess_rapid: { record: { win: 6, draw: 1, loss: 1 } } };
  const history = { data, loadingOlder: false, error: false, retry: vi.fn() };
  performanceHook.mockReturnValue(history);
  const player = profile('example', 1800);
  player.stats.chess_rapid!.record = { win: 33, draw: 5, loss: 2 };
  const rerender = renderCard(player);

  const select = (mode: string) => {
    fireEvent.click(format().getByText(mode));
    rerender(player);
  };

  const metric = (label: string) => screen.getByText(label).parentElement!;
  const value = (label: string) =>
    screen.getByText(label).nextElementSibling?.textContent;
  const historyRegion = () => screen.getByLabelText('Rating History');

  expect(screen.queryByText('Win Streak')).toBeNull();
  expect(screen.queryByText('Rating')).toBeNull();
  expect(value('Games')).toBe('40');
  expect(historyRegion().innerHTML).toMatch(/>Rating History<\/h2>/);
  expect(historyRegion().textContent).toContain(
    'Choose a format to see your rating journey'
  );

  for (const mode of ['Rapid', 'Blitz', 'Bullet'])
    expect(historyRegion().textContent).toContain(mode);

  for (const [mode, count, detail] of [
    ['Rapid', 3, 'Since Dec 5th, 2026'],
    ['Blitz', 1, 'Since Dec 21st, 2026'],
    ['Bullet', 0, 'No Active Streak']
  ] as const) {
    select(mode);
    expect(screen.queryByLabelText('Rating History')).toBeNull();
    expect(value('Win Streak')).toBe(String(count));
    expect(metric('Win Streak').textContent).toContain(detail);
    expect(
      metric('Win Streak').querySelector('svg')?.getAttribute('fill')
    ).toBe(count >= 3 ? 'currentColor' : 'none');

    for (const label of ['Rating', 'Win Streak']) {
      const html = metric(label).innerHTML;
      expect(html).toContain(label);
      expect(html).not.toMatch(/<button|aria-haspopup|role="button"|tabindex/i);
    }
  }

  history.loadingOlder = true;
  select('Rapid');
  expect(screen.queryByLabelText('Chart')).toBeNull();
  const loadingHtml = historyRegion().innerHTML;
  expect(loadingHtml).toMatch(/>Rating History<\/h2>/);
  expect(loadingHtml).toMatch(/Loading rating history/);
  expect(loadingHtml).toMatch(/data-slot="skeleton"/);
  expect(value('Games')).toBe('40');
  expect(value('Win Streak')).toBe('3');
  history.error = true;
  rerender(player);
  fireEvent.click(within(historyRegion()).getByText('Try Again'));
  expect(history.retry).toHaveBeenCalledTimes(1);
  expect(historyRegion().innerHTML).toMatch(
    /Rating History Is Unavailable.*Try Again/
  );
  expect(value('Win Streak')).toBe('3');
  expect(historyRegion().innerHTML).not.toMatch(/data-slot="skeleton"/);
  history.loadingOlder = false;
  history.error = false;
  rerender(player);
  expect(screen.getByLabelText('Chart').textContent).toBe('chess_rapid/all');
  fireEvent.change(period(), { target: { value: '7' } });
  rerender(player);
  expect(value('Games')).toBe('8');
  expect(value('Win Rate')).toBe('75.0%');
  expect(value('Win Streak')).toBe('3');
  expect(metric('Win Streak').textContent).toContain('Since Dec 5th, 2026');
  expect(value('Rating')).toBe('1,800');
  select('All');
  expect(screen.queryByText('Win Streak')).toBeNull();
  expect(screen.queryByText('Rating')).toBeNull();
  fireEvent.click(within(historyRegion()).getByText('Blitz'));
  rerender(player);
  expect(screen.getByLabelText('Chart').textContent).toBe('chess_blitz/7');
  expect(screen.queryByLabelText('Rating History')).toBeNull();
});
