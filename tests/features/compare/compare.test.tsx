import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import Navigation from '@/components/layout/Navigation';
import calculateStats from '@/domain/statistics';
import { parsePlayerInput } from '@/domain/username';
import HeadToHeadResults from '@/features/compare/components/HeadToHeadResults';
import PlayerStats from '@/features/compare/components/PlayerStats';
import { calculateMatchForecast } from '@/features/compare/forecast';
import {
  archiveMonths,
  recentGames,
  recentOpponents,
  headToHead
} from '@/features/compare/games';
import type { Archive } from '@/features/compare/hooks/useCompareArchive';
import type { ComparePlayer } from '@/features/compare/hooks/useCompareProfile';
import {
  readComparePeriod,
  rememberComparePeriod,
  type Period
} from '@/features/compare/periods';
import {
  parseCompareSelection,
  duplicateError,
  usernameError
} from '@/features/compare/routing';
import { compareUrl } from '@/lib/compareUrl';
import { compactGame } from '@/server/chesscom/gameDetails';
import { archiveGames } from '@/server/services/history';
import type { HistoryGame } from '@/types/domain';
import { now, player, opponent, novemberGames } from '../../fixtures/compare';
import { baseGame } from '../../fixtures/historyGame';
import { createRouter } from '../../fixtures/router';

const router = createRouter('/history?username=example');
vi.mock('next/router', () => ({ useRouter: () => router }));

const rapid = 'chess_rapid';
const day = 86400;

test('Compare starts empty and shared links restore both players and mode', () => {
  expect(compareUrl()).toBe('/compare');
  expect(parseCompareSelection({})).toStrictEqual({
    username: '',
    opponent: '',
    mode: rapid,
    error: ''
  });
  expect(parseCompareSelection({ opponent: 'Rival' }).username).toBe('');

  for (const mode of ['rapid', 'blitz', 'bullet'] as const) {
    const url = compareUrl('@Example', 'Rival', `chess_${mode}`);
    expect(url).toBe('/compare?username=example&opponent=rival&mode=' + mode);
    const pair = parseCompareSelection(
      Object.fromEntries(new URL(url, 'https://example.org').searchParams)
    );
    expect(pair).toStrictEqual({
      username: 'example',
      opponent: 'rival',
      mode: 'chess_' + mode,
      error: ''
    });
  }

  expect(parseCompareSelection({ mode: 'all' }).mode).toBe(rapid);
});

test('Compare carries over the viewed player and starts fresh when reselected', () => {
  const href = (name: string) =>
    screen.getByRole('link', { name }).getAttribute('href');
  const { rerender } = render(<Navigation />);
  expect(href('Compare')).toBe('/compare?username=example');
  router.navigate('/?username=example');
  rerender(<Navigation />);
  expect(href('Compare')).toBe('/compare?username=example');
  router.navigate('/compare?username=example&opponent=rival&mode=bullet');
  rerender(<Navigation />);
  expect(href('Overview')).toBe('/?username=example');
  expect(href('History')).toBe('/history?username=example');
  expect(href('Compare')).toBe('/compare');
});

test('invalid and duplicate handles never replace the other side', () => {
  expect(parsePlayerInput('  @First Player_1 ')).toBe('first-player_1');

  for (const invalid of [
    '@',
    'a/b',
    'a'.repeat(101),
    'https://other.org/member/test',
    ['test']
  ]) {
    expect(parsePlayerInput(invalid)).toBe('');
    const pair = parseCompareSelection({
      username: invalid,
      opponent: 'Valid'
    });
    expect(pair.error).toBe(usernameError);
    expect(pair.username).toBe('');
    expect(pair.opponent).toBe('valid');
  }

  for (const opponent of [
    'EXAMPLE',
    '@Example',
    'https://www.chess.com/member/Example/?ref=share'
  ]) {
    const pair = parseCompareSelection({ username: 'example', opponent });
    expect(pair.error).toBe(duplicateError);
    expect(pair.username).toBe('example');
    expect(pair.opponent).toBe('');
  }
});

test('archive months cross years in UTC and include a cutoff on the last day of a month', () => {
  const january = Date.UTC(2027, 0, 29, 23, 59, 59) / 1000;
  expect(archiveMonths(january)).toStrictEqual([
    '2027-01',
    '2026-12',
    '2026-11',
    '2026-10'
  ]);
  expect(archiveMonths(january, 30)).toStrictEqual(['2027-01', '2026-12']);
  expect(archiveMonths(Date.UTC(2024, 2, 1) / 1000, 30)).toStrictEqual([
    '2024-03',
    '2024-02',
    '2024-01'
  ]);
});

test('six months and one year clamp UTC month ends and include the exact cutoff', () => {
  for (const [period, end, start, count] of [
    ['6m', '2024-08-31', '2024-02-29', 7],
    ['6m', '2026-03-31', '2025-09-30', 7],
    ['1y', '2024-02-29', '2023-02-28', 13],
    ['1y', '2025-02-28', '2024-02-28', 13]
  ] as const) {
    const timestamp = (date: string) => Date.parse(date + 'T23:59:59Z') / 1000;
    const months = archiveMonths(timestamp(end), period);
    expect(months.length).toBe(count);
    expect(months[0]).toBe(end.slice(0, 7));
    expect(months.at(-1)).toBe(start.slice(0, 7));
    const first = { ...baseGame, id: 'first', timestamp: timestamp(start) };
    const earlier = {
      ...baseGame,
      id: 'earlier',
      timestamp: first.timestamp - 1
    };
    expect(recentGames([earlier, first], timestamp(end), period)).toStrictEqual(
      [first]
    );
  }
});

test('rolling windows use exact timestamps, remove duplicate IDs and sort newest first', () => {
  for (const period of [30, 90] as const) {
    const cutoff = now - period * day;
    const games = [cutoff, cutoff - 1, now, now + 1, cutoff + 1].map(
      (timestamp, id) => ({
        ...baseGame,
        id: String(id),
        timestamp
      })
    );
    expect(recentGames([...games, { ...games[0] }], now, period)).toStrictEqual(
      [games[2], games[4], games[0]]
    );
  }
});

const games = archiveGames(
  novemberGames.map(compactGame),
  player.username,
  '2026-11',
  now
);

test('November Rapid fixture records one win each from opposite colors and no Blitz meetings', () => {
  expect(games.length).toBe(2);
  expect(games[0].moves).toBe(24);
  expect(games[0].finish).toBe('Checkmate');
  expect(games[0].color).toBe('white');
  expect(games[0].outcome).toBe('loss');
  expect(compareUrl(player.username, opponent.username, games[0].mode)).toBe(
    '/compare?username=rdefazio&opponent=chapaev136&mode=rapid'
  );
  expect(headToHead(games, 'CHAPAEV136', rapid).counts).toStrictEqual({
    win: 1,
    draw: 0,
    loss: 1
  });
  expect(headToHead(games, 'chapaev136', 'chess_blitz').meetings.length).toBe(
    0
  );
  expect(recentGames(games, now, 30)).toStrictEqual([games[0]]);
});

function comparePlayer(
  name: string,
  overrides: Partial<ComparePlayer> = {}
): ComparePlayer {
  return {
    name,
    loading: false,
    error: false,
    avatar: undefined,
    rating: undefined,
    stats: undefined,
    retry: vi.fn(),
    ...overrides
  };
}

function results(
  archive: Partial<Archive>,
  {
    second = {},
    firstRating,
    period = 90,
    setPeriod = vi.fn()
  }: {
    second?: Partial<ComparePlayer>;
    firstRating?: number;
    period?: Period;
    setPeriod?: (period: Period) => void;
  }
) {
  return (
    <HeadToHeadResults
      first={comparePlayer(player.username, { rating: firstRating })}
      second={comparePlayer(opponent.username, second)}
      mode={rapid}
      period={period}
      setPeriod={setPeriod}
      archive={{
        games: undefined,
        error: undefined,
        retry: vi.fn(),
        ...archive
      }}
    />
  );
}

test('exact opponents, draws and full record totals are independent of the three displayed games', () => {
  const draw: HistoryGame = { ...games[1], id: 'draw', outcome: 'draw' };
  const more = { ...games[0], id: 'more', black: { username: 'chapaev136' } };
  const similar = {
    ...more,
    id: 'similar',
    black: { username: 'chapaev1360' }
  };
  const archive = [...games, draw, more, similar];
  const record = headToHead(archive, opponent.username, rapid);
  expect(record.counts).toStrictEqual({ win: 1, draw: 1, loss: 2 });
  expect(record.meetings.length).toBe(4);
  render(results({ games: archive }, { second: { rating: 1276 } }));
  expect(screen.getAllByText('Englund Gambit')).toHaveLength(3);
  expect(
    screen.getByText(/Both players need a current Rapid rating/)
  ).toBeDefined();
  expect(screen.queryByText('Pts')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'View All 4' }));
  expect(screen.getAllByText('Englund Gambit')).toHaveLength(4);
  fireEvent.click(screen.getByRole('button', { name: 'Show Fewer' }));
  expect(screen.getAllByText('Englund Gambit')).toHaveLength(3);
});

test('Compare title-cases results and game details while preserving usernames', () => {
  const meetings = [games[0], { ...games[1], opening: undefined, moves: 1 }];
  const { container } = render(
    results(
      { games: meetings },
      { second: { rating: opponent.rating }, firstRating: player.rating }
    )
  );
  const text = container.textContent;
  expect(text).toMatch(/rdefazio Wins.*Chapaev136 Wins/);
  expect(text).toMatch(/10 Games.*4\.9 Pts.*5\.1 Pts/);
  expect(text).toMatch(
    /Englund Gambit.*Nov 14, 2026.*Chapaev136 Won.*24 Moves/
  );
  expect(text).toMatch(/Standard Chess.*rdefazio Won.*1 Move(?!s)/);
});

test('Compare restores valid periods within a tab and defaults to 90 days', () => {
  const storage = window.sessionStorage;
  expect(readComparePeriod()).toBe(90);

  for (const period of ['1y', 30, '6m', 90] as const) {
    rememberComparePeriod(period);
    expect(readComparePeriod()).toBe(period);
  }

  expect(storage.length).toBe(1);
  storage.setItem(storage.key(0)!, 'unknown');
  expect(readComparePeriod()).toBe(90);
  storage.clear();
  vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
    throw new Error('Storage blocked');
  });
  expect(readComparePeriod()).toBe(90);
  expect(() => rememberComparePeriod('1y')).not.toThrow();
});

test('empty head-to-head results offer Last Year only for shorter periods', () => {
  for (const [period, label] of [
    [30, 'Last 30 Days'],
    [90, 'Last 90 Days'],
    ['6m', 'Last 6 Months'],
    ['1y', 'Last Year']
  ] as const) {
    const setPeriod = vi.fn();
    const { unmount } = render(results({ games: [] }, { period, setPeriod }));
    expect(screen.getAllByRole('option')).toHaveLength(4);
    expect(screen.getByRole('option', { selected: true }).textContent).toBe(
      label
    );
    expect(
      screen.getByText(
        'No rated Rapid meetings in the ' + label.toLowerCase() + '.'
      )
    ).toBeDefined();

    if (period === '1y')
      expect(screen.queryByText('Check Last Year')).toBeNull();
    else {
      fireEvent.click(screen.getByRole('button', { name: 'Check Last Year' }));
      expect(setPeriod).toHaveBeenCalledWith('1y');
      expect(document.activeElement).toBe(
        screen.getByRole('combobox', { name: 'Head-to-Head Period' })
      );
    }

    unmount();
  }
});

test('Compare loads ratings and head-to-head results independently', () => {
  const { container, rerender } = render(
    results(
      { games },
      { second: { loading: true }, firstRating: player.rating }
    )
  );
  const skeleton = () => container.querySelector('[data-slot=skeleton]');
  expect(screen.getByText(/Loading ratings/)).toBeDefined();
  expect(skeleton()).toBeTruthy();
  expect(
    screen.getByRole('heading', { name: 'Recent Meetings' })
  ).toBeDefined();
  expect(container.textContent).not.toMatch(
    /Both players need|Loading head-to-head|Check Last Year/
  );
  const players = {
    second: { rating: opponent.rating },
    firstRating: player.rating
  };
  rerender(results({}, players));
  expect(screen.getByText(/Loading head-to-head/)).toBeDefined();
  expect(skeleton()).toBeTruthy();
  expect(screen.getByText('Expected Score')).toBeDefined();
  expect(container.textContent).not.toMatch(
    /No rated|Loading ratings|Check Last Year/
  );
  const retry = vi.fn();
  rerender(results({ error: 'Missing history', retry }, players));
  expect(screen.getByText('Missing history')).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(retry).toHaveBeenCalledOnce();
  expect(screen.getByText('Expected Score')).toBeDefined();
  expect(skeleton()).toBeNull();
  expect(screen.queryByText('Check Last Year')).toBeNull();
});

test('suggestions take four distinct opponents in encounter order across all modes', () => {
  const others: HistoryGame[] = ['A', 'B', 'C', 'D'].map((username, i) => ({
    ...games[0],
    id: username,
    black: { username },
    mode: i % 2 ? 'chess_blitz' : 'chess_bullet'
  }));
  expect(recentOpponents([...games, ...others])).toStrictEqual([
    games[0],
    ...others.slice(0, 3)
  ]);
  expect(recentOpponents([...games, ...others], 'chapaev136')).toStrictEqual(
    others
  );
});

test('forecast rounds complementary points and rejects missing or invalid ratings', () => {
  expect(calculateMatchForecast(1400, 1400)).toStrictEqual([5, 5]);
  expect(calculateMatchForecast(1470, 1400)).toStrictEqual([6, 4]);
  expect(calculateMatchForecast(1400, 1470)).toStrictEqual([4, 6]);
  expect(calculateMatchForecast(1272, 1276)).toStrictEqual([4.9, 5.1]);

  // Include malformed API values outside the declared numeric type.
  for (const rating of [
    null,
    undefined,
    Infinity,
    NaN,
    0,
    -1,
    '1234'
  ] as number[]) {
    expect(calculateMatchForecast(rating, 1400)).toBeNull();
    expect(calculateMatchForecast(1400, rating)).toBeNull();
  }
});

test('ratings highlight the selected mode and lifetime records follow it', () => {
  const game = (rating: number, win: number, loss: number, draw: number) => ({
    last: { rating },
    record: { win, loss, draw }
  });
  const left = {
    chess_rapid: game(1842, 1000, 300, 100),
    chess_blitz: game(1653, 200, 200, 10),
    chess_bullet: game(1498, 110, 515, 65)
  };
  const right = { chess_rapid: game(1764, 2, 1, 0) };
  const first = comparePlayer('Left', {
    stats: { ...left, calculatedStats: calculateStats(left) }
  });
  const second = comparePlayer('Right', {
    stats: { ...right, calculatedStats: calculateStats(right) }
  });
  const cells = () => screen.getAllByRole('cell').map(cell => cell.textContent);
  const { rerender } = render(
    <PlayerStats
      first={first}
      second={second}
      mode={rapid}
    />
  );
  expect(screen.getByText('Lifetime · Rapid')).toBeDefined();
  expect(cells()).toStrictEqual([
    '1,842',
    '1,764',
    '1,653',
    'Unrated',
    '1,498',
    'Unrated',
    '1,000',
    '2',
    '300',
    '1',
    '100',
    '0',
    '71.4%',
    '66.7%'
  ]);
  rerender(
    <PlayerStats
      first={first}
      second={second}
      mode='chess_blitz'
    />
  );
  expect(
    screen
      .getByRole('cell', { name: '1,653' })
      .closest('tr')
      ?.getAttribute('aria-current')
  ).toBe('true');
  expect(screen.getByText('Lifetime · Blitz')).toBeDefined();
  expect(cells().slice(6)).toStrictEqual([
    '200',
    '0',
    '200',
    '0',
    '10',
    '0',
    '48.8%',
    '—'
  ]);
  rerender(
    <PlayerStats
      first={first}
      second={second}
      mode='chess_bullet'
    />
  );
  expect(screen.getByText('Lifetime · Bullet')).toBeDefined();
  expect(cells().slice(6)).toStrictEqual([
    '110',
    '0',
    '515',
    '0',
    '65',
    '0',
    '15.9%',
    '—'
  ]);
});

test('empty, pending and failed profiles do not show a fabricated win rate', () => {
  const empty = comparePlayer('New', {
    stats: { calculatedStats: calculateStats({}) }
  });
  const { container, rerender } = render(
    <PlayerStats
      first={empty}
      second={comparePlayer('Pending', { loading: true })}
      mode={rapid}
    />
  );
  expect(container.querySelectorAll('[data-slot=skeleton]')).toHaveLength(7);
  rerender(
    <PlayerStats
      first={empty}
      second={comparePlayer('Missing', { error: true })}
      mode={rapid}
    />
  );
  expect(screen.getAllByRole('cell', { name: '—' })).toHaveLength(8);
  expect(screen.getAllByRole('cell', { name: '0' })).toHaveLength(3);
});
