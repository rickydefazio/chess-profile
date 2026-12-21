import { render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import ModeSelector from '@/components/ModeSelector';
import calculateRecent from '@/domain/performance';
import calculateStats from '@/domain/statistics';
import PlayerOverview from '@/features/overview/components/PlayerOverview';
import ProfileHeader from '@/features/overview/components/ProfileHeader';
import useRecentPerformance from '@/features/overview/hooks/useRecentPerformance';
import { overviewSelection, overviewUrl } from '@/features/overview/routing';
import type {
  OverviewMode,
  PlayerStats,
  RecentPerformance,
  TimePeriod
} from '@/types/domain';
import { profile } from '../../fixtures/profile';
import { createRouter } from '../../fixtures/router';

let router: ReturnType<typeof createRouter>;
vi.mock('next/router', () => ({ useRouter: () => router }));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('next/dynamic', () => ({ default: () => () => null }));
vi.mock('@/features/overview/hooks/useRecentPerformance', () => ({
  default: vi.fn()
}));

function renderPlayerOverview(
  stats: Omit<PlayerStats, 'calculatedStats'>,
  {
    mode = 'all',
    period = 'all',
    recentPeriods,
    joined,
    timestamp = Date.UTC(2026, 11, 15) / 1000,
    loading = false
  }: {
    mode?: OverviewMode;
    period?: TimePeriod;
    recentPeriods?: Partial<RecentPerformance['periods']>;
    joined?: number;
    timestamp?: number;
    loading?: boolean;
  } = {}
) {
  router = createRouter(overviewUrl('example', mode, period));
  const player = profile('example');
  player.profile.joined = joined;
  player.timestamp = timestamp;
  player.stats = { ...stats, calculatedStats: calculateStats(stats) };
  const summary = calculateRecent([], 'example', timestamp);
  vi.mocked(useRecentPerformance).mockReturnValue({
    data: recentPeriods
      ? {
          ...summary,
          periods: { ...summary.periods, ...recentPeriods },
          history: []
        }
      : undefined,
    loadingOlder: false,
    error: !loading && !recentPeriods,
    retry: vi.fn()
  });
  const view = render(
    <PlayerOverview
      username='example'
      player={player}
    />
  );
  const [, older, enabled] = vi.mocked(useRecentPerformance).mock.lastCall!;
  expect(enabled).toBe(mode !== 'puzzles');

  if (mode === 'puzzles') expect(older).toBe(false);

  return view;
}

function expectMetric(label: string, value: string, detail?: string) {
  const metric = within(screen.getByText(label).parentElement!);
  expect(metric.getByText(value)).toBeDefined();

  if (detail) expect(metric.getByText(detail)).toBeDefined();
}

test('All view shows the career peak and current leader independently of the period', () => {
  const stats = {
    chess_rapid: {
      last: { rating: 1510 },
      best: { rating: 1700 },
      record: { win: 10, loss: 5, draw: 2 }
    },
    chess_blitz: {
      last: { rating: 1642 },
      best: { rating: 1680 },
      record: { win: 20, loss: 10, draw: 3 }
    },
    chess_bullet: {
      last: { rating: 1490 },
      record: { win: 8, loss: 12, draw: 0 },
      best: { rating: 1720, date: Date.UTC(2024, 2, 1) / 1000 }
    }
  };

  function leaders() {
    expectMetric('Peak Rating', '1,720', 'Bullet · Mar 2024');
    expectMetric('Top Format', 'Blitz', 'Current Rating 1,642');
  }

  const all = renderPlayerOverview(stats);
  leaders();
  expectMetric('Games', '70');
  expectMetric('Win Rate', '54.3%');
  expect(
    screen.getByText(/Both are independent of the date filter\./)
  ).toBeDefined();
  expect(screen.queryByText(/^(Rating|Win Streak)$/)).toBeNull();
  all.unmount();
  const weekly = renderPlayerOverview(stats, {
    period: '7',
    recentPeriods: {
      7: { chess_rapid: { record: { win: 3, loss: 1, draw: 0 } } }
    }
  });
  leaders();
  expectMetric('Games', '4', '0.6 Per Day');
  expectMetric('Win Rate', '75.0%', '3 Wins');
  weekly.unmount();
  renderPlayerOverview(stats, { mode: 'chess_blitz' });
  expect(screen.queryByText(/^(Peak Rating|Top Format)$/)).toBeNull();
  expectMetric('Rating', '1,642');
  expect(screen.getByText('Win Streak')).toBeDefined();
});

test('Rating shows the selected career peak in UTC regardless of the period', () => {
  const record = { win: 6, loss: 2, draw: 0 };
  const stats = {
    chess_rapid: {
      last: { rating: 1584 },
      record,
      best: { rating: 1720, date: Date.UTC(2024, 2, 1) / 1000 }
    },
    chess_blitz: { last: { rating: 1200 }, record, best: { rating: 1390 } },
    chess_bullet: { last: { rating: 950 }, record }
  };

  for (const period of ['all', '7'] as const) {
    const { unmount } = renderPlayerOverview(stats, {
      mode: 'chess_rapid',
      period
    });
    expectMetric('Rating', '1,584', 'Peak 1,720 · Mar 2024');
    expect(screen.getByText('Win Streak')).toBeDefined();
    unmount();
  }

  const blitz = renderPlayerOverview(stats, { mode: 'chess_blitz' });
  expectMetric('Rating', '1,200', 'Peak 1,390');
  blitz.unmount();
  const bullet = renderPlayerOverview(stats, { mode: 'chess_bullet' });
  expectMetric('Rating', '950', 'No Peak Recorded');
  bullet.unmount();
  renderPlayerOverview(stats);
  expectMetric('Peak Rating', '1,720', 'Rapid · Mar 2024');
});

test('All view handles missing peaks and current ratings independently', () => {
  const empty = renderPlayerOverview({});
  expectMetric('Peak Rating', '—', 'No Peak Recorded');
  expectMetric('Top Format', '—', 'No Rating Recorded');
  expectMetric('Games', '0');
  expectMetric('Win Rate', '—');
  empty.unmount();
  renderPlayerOverview({
    chess_rapid: {
      last: { rating: 1200 },
      record: { win: 0, loss: 1, draw: 0 }
    }
  });
  expectMetric('Peak Rating', '—', 'No Peak Recorded');
  expectMetric('Top Format', 'Rapid', 'Current Rating 1,200');
});

test('tied peaks follow format order and a missing date leaves just the format', () => {
  const mode = {
    last: { rating: 1200 },
    best: { rating: 1300 },
    record: { win: 3, loss: 1, draw: 0 }
  };
  renderPlayerOverview({ chess_blitz: mode, chess_rapid: mode });
  expectMetric('Peak Rating', '1,300', 'Rapid');
  expect(screen.getByText('Top Format')).toBeDefined();
  expect(screen.queryByText(/Invalid Date/)).toBeNull();
});

test('All Time uses account age and handles short, inactive and undated accounts', () => {
  const timestamp = Date.UTC(2026, 11, 15) / 1000;
  const stats = {
    chess_rapid: {
      last: { rating: 900 },
      record: { win: 1, loss: 2, draw: 1 }
    },
    chess_blitz: {
      last: { rating: 800 },
      record: { win: 28, loss: 0, draw: 0 }
    }
  };

  for (const [days, mode, games, average, wins] of [
    [10, 'all', '32', '3.2 Per Day', '29 Wins'],
    [10, 'chess_rapid', '4', '0.4 Per Day', '1 Win'],
    [0, 'all', '32', '32.0 Per Day', '29 Wins'],
    [1000, 'all', '32', '<0.1 Per Day', '29 Wins'],
    [undefined, 'all', '32', 'All Time', '29 Wins']
  ] as const) {
    const { unmount } = renderPlayerOverview(stats, {
      mode,
      timestamp,
      joined: days == null ? undefined : timestamp - days * 86400
    });
    expectMetric('Games', games, average);
    expect(screen.getByText(wins)).toBeDefined();

    if (days == null)
      expect(screen.queryByText(/Per Day|Infinity|NaN/)).toBeNull();

    unmount();
  }
});

test.each(['365', 'all'] as const)(
  'the current rating remains visible while the %s view waits for a streak',
  period => {
    const { container } = renderPlayerOverview(
      {
        chess_rapid: {
          last: { rating: 1250 },
          record: { win: 3, loss: 1, draw: 0 }
        }
      },
      { mode: 'chess_rapid', period, loading: true }
    );
    expectMetric('Rating', '1,250');
    const pending =
      period === 'all' ? ['Win Streak'] : ['Win Streak', 'Games', 'Win Rate'];
    expect(container.querySelectorAll('[aria-busy=true]')).toHaveLength(
      pending.length
    );

    for (const label of pending) {
      expect(
        screen
          .getByText(label)
          .parentElement?.querySelector('[aria-busy=true] [data-slot=skeleton]')
      ).toBeTruthy();
    }

    if (period === 'all') {
      expectMetric('Games', '4');
      expectMetric('Win Rate', '75.0%');
    }

    expect(
      screen.queryByText(/No Active Streak|Unavailable|Try Again/)
    ).toBeNull();
  }
);

test('Overview distinguishes no wins, no games and unavailable statistics', () => {
  const options = { mode: 'chess_rapid', period: '30' } as const;

  for (const loss of [12, 0]) {
    const { unmount } = renderPlayerOverview(
      {},
      {
        ...options,
        recentPeriods: {
          30: { chess_rapid: { record: { win: 0, draw: 0, loss } } }
        }
      }
    );
    expectMetric('Rating', '—', 'No Peak Recorded');
    expectMetric('Win Streak', '0', 'No Active Streak');
    expectMetric('Games', String(loss), loss ? '0.4 Per Day' : '0.0 Per Day');
    expectMetric('Win Rate', loss ? '0.0%' : '—', '0 Wins');
    unmount();
  }

  renderPlayerOverview({}, options);
  expect(screen.queryByText(/No Active Streak|Per Day|0 Wins/)).toBeNull();
});

test('Puzzles shows the peak rating and best Rush run independently of game history', () => {
  const stats = {
    tactics: {
      highest: { rating: 1937, date: Date.UTC(2026, 11, 9) / 1000 },
      lowest: { rating: 1486 }
    },
    puzzleRush: {
      best: { score: 28, totalAttempts: 31 },
      daily: { score: 20, totalAttempts: 22 }
    }
  };
  renderPlayerOverview(stats, { mode: 'puzzles' });
  expect(screen.getByText('Puzzles')).toBeDefined();
  expectMetric('Highest Rated', '1,937', 'Dec 9, 2026');
  expectMetric('Best Puzzle Rush', '28', '31 Attempts');
  expect(screen.queryByLabelText('Time Period')).toBeNull();
  expect(
    screen.queryByText(
      /Rating History|Win Streak|Win Rate|Performance|1,486|22 Attempts/
    )
  ).toBeNull();
});

test('Puzzles distinguishes missing records from a zero score', () => {
  const empty = renderPlayerOverview({}, { mode: 'puzzles' });
  expect(screen.getAllByText('—')).toHaveLength(2);
  empty.unmount();
  renderPlayerOverview(
    { puzzleRush: { best: { score: 0 } } },
    { mode: 'puzzles' }
  );
  expectMetric('Highest Rated', '—');
  expectMetric('Best Puzzle Rush', '0');
  expect(screen.queryByText(/Attempts|Invalid Date/)).toBeNull();
});

test('the shared format selector keeps puzzles exclusive to Overview', () => {
  for (const props of [{ compact: true }, { hideAll: true }]) {
    const { unmount } = render(
      <ModeSelector
        {...props}
        value='chess_rapid'
        aria-label='Game Format'
        onValueChange={vi.fn()}
      />
    );
    expect(screen.getByText('Rapid')).toBeDefined();
    expect(screen.queryByText('Puzzles')).toBeNull();
    unmount();
  }
});

test('overviewUrl and overviewSelection round-trip mode and period without confusing All + All Time with a new lookup', () => {
  expect(overviewUrl()).toBe('/');
  expect(overviewUrl('   ', 'chess_blitz', '30')).toBe('/');
  expect(overviewUrl('Example')).toBe('/?username=example');
  expect(overviewUrl('Example', 'all', 'all')).toBe(
    '/?username=example&mode=all'
  );
  expect(overviewUrl('Example', 'puzzles', '30')).toBe(
    '/?username=example&mode=puzzles'
  );

  for (const [mode, slug] of [
    ['all', null],
    ['chess_rapid', 'rapid'],
    ['chess_blitz', 'blitz'],
    ['chess_bullet', 'bullet']
  ] as const) {
    for (const period of ['all', '7', '30', '90', '365'] as const) {
      const url = overviewUrl('Example', mode, period);
      const expected =
        '/?username=example' +
        (slug ? `&mode=${slug}` : period === 'all' ? '&mode=all' : '') +
        (period !== 'all' ? `&period=${period}` : '');
      expect(url).toBe(expected);
      expect(
        overviewSelection(
          Object.fromEntries(new URL(url, 'https://example.org').searchParams)
        )
      ).toStrictEqual({ username: 'example', mode, period });
    }
  }

  expect(
    overviewSelection({ username: 'Example', mode: 'puzzles', period: '30' })
  ).toStrictEqual({ username: 'example', mode: 'puzzles', period: 'all' });
  expect(
    overviewSelection({ username: 'Example', mode: 'BLITZ', period: '90' })
  ).toStrictEqual({ username: 'example', mode: 'chess_blitz', period: '90' });
  expect(
    overviewSelection({ username: ['Example'], mode: 'daily', period: '14' })
  ).toStrictEqual({ username: '', mode: 'all', period: 'all' });
  expect(overviewSelection({ mode: ['blitz'], period: ['30'] })).toStrictEqual({
    username: '',
    mode: 'all',
    period: 'all'
  });
});

test('ProfileHeader shows Member Since next to Last Online when joined is present', () => {
  render(
    <ProfileHeader
      profile={{
        username: 'hikaru',
        name: 'Hikaru Nakamura',
        url: 'https://www.chess.com/member/hikaru',
        location: 'Sunrise, Florida',
        lastOnline: Date.UTC(2026, 11, 14, 12, 0, 0) / 1000,
        joined: Date.UTC(2014, 0, 15, 12, 0, 0) / 1000
      }}
    />
  );
  const last = screen.getByText(/^Last Online /);
  expect(last.matches('time.capitalize')).toBe(true);
  expect(last.nextElementSibling).toBe(
    screen.getByText('Member Since Jan 2014')
  );
  expect(last.nextElementSibling?.getAttribute('datetime')).toBe('2014-01-15');
});

test('ProfileHeader omits Member Since when joined is missing or invalid', () => {
  for (const joined of [undefined, 0, Number.NaN]) {
    const { unmount } = render(
      <ProfileHeader
        profile={{ ...profile('example').profile, name: '', joined }}
      />
    );
    expect(screen.queryByText(/Member Since|Invalid DateTime/)).toBeNull();
    unmount();
  }
});
