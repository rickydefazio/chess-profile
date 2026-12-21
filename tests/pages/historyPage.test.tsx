import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import useGameArchive from '@/features/history/hooks/useGameArchive';
import History from '@/pages/history';
import type { HistoryGame } from '@/types/domain';
import { baseGame, novemberRatings, ratedGame } from '../fixtures/historyGame';
import { createRouter } from '../fixtures/router';

let router: ReturnType<typeof createRouter>;
vi.mock('next/router', () => ({ useRouter: () => router }));
vi.mock('@/features/history/hooks/useGameArchive', () => ({
  default: vi.fn()
}));
const archive = vi.mocked(useGameArchive);

beforeEach(() => {
  vi.setSystemTime(new Date('2026-12-15T12:00:00Z'));
  router = createRouter('/history?username=example&month=2025-09');
  archive.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
});

function monthData(games?: HistoryGame[], error?: string) {
  return { games, error, retry: vi.fn() };
}

function requestedMonths() {
  return archive.mock.calls.map(([, month]) => month);
}

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function selectDay(date: string) {
  fireEvent.click(
    screen.getByRole('button', { name: new RegExp('^' + date + ' · ') })
  );
}

function summary(period: string) {
  const region = screen.getByRole('region', { name: period + ' Summary' });
  expect(
    within(region).getByRole('heading', { name: period + ' Rating Change' })
  ).toBeDefined();

  return region;
}

test('a shared History URL opens the requested calendar and filtered games immediately', () => {
  router.navigate('/history?username=example&month=2025-09&mode=blitz');
  archive.mockReturnValue(
    monthData([baseGame, { ...baseGame, id: '2', mode: 'chess_rapid' }])
  );
  render(<History />);
  expect(archive.mock.calls).toStrictEqual([
    ['example', '2025-09'],
    ['example', '2025-08']
  ]);
  expect(screen.getByRole('button', { name: 'September 2025' })).toBeDefined();
  expect(screen.getByRole('button', { name: 'This Month' })).toBeDefined();
  expect(screen.getByText('1 Game · 1 Active Day')).toBeDefined();
  expect(screen.getByText('1–1 of 1 Game')).toBeDefined();
  expect(
    screen.getByRole('heading', { name: 'Games', level: 2 })
  ).toBeDefined();
});

test('History separates the selected date from the filtered game count', () => {
  const games = (
    ['win', 'draw', 'loss', 'win', 'loss', 'win', 'loss', 'win'] as const
  ).map((outcome, i) => ({ ...baseGame, id: String(i), day: 4, outcome }));
  archive.mockReturnValue(monthData(games));
  render(<History />);
  selectDay('September 4, 2025');
  const calendar = screen.getByRole('region', { name: 'Activity and Results' });
  expect(screen.getByRole('heading', { name: 'September 4' })).toBeDefined();
  expect(screen.getByRole('button', { name: 'Full Month' })).toBeDefined();
  expect(calendar.textContent).toMatch(
    /September 4.*8 Games.*4 Wins.*1 Draw.*3 Losses/
  );
  expect(screen.getByText('1–6 of 8 Games')).toBeDefined();
  change('Result', 'draw');
  expect(calendar.textContent).toMatch(/September 4.*8 Games/);
  expect(screen.getByText('1–1 of 1 Game')).toBeDefined();
});

test('History keeps the UTC note by the heading and hides list controls for empty months', () => {
  archive.mockReturnValue(monthData([]));
  const { rerender } = render(<History />);
  const heading = screen.getByRole('heading', { name: 'Game History' });
  const note = screen.getByText('Rated Standard Games · Dates in UTC');
  expect(heading.compareDocumentPosition(note)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING
  );
  expect(
    note.compareDocumentPosition(screen.getByLabelText('Game Format'))
  ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(screen.getByText(/No Rated Standard Games This Month/)).toBeDefined();
  expect(screen.queryByText('Newest First')).toBeNull();
  expect(
    screen.queryByRole('button', { name: /Previous Games|Next Games/ })
  ).toBeNull();
  archive.mockReturnValue(monthData([baseGame]));
  rerender(<History />);
  expect(screen.getByText('Newest First')).toBeDefined();
  expect(screen.getByText('1–1 of 1 Game')).toBeDefined();
  expect(screen.getByRole('button', { name: 'Next Games' })).toBeDefined();
});

test('History shows placeholders only while the month is pending, without announcing false totals', () => {
  archive.mockReturnValue(monthData());
  const { container, rerender } = render(<History />);
  expect(screen.getByText(/Loading games/)).toBeDefined();
  expect(screen.getByRole('button', { name: 'Previous Month' })).toBeDefined();
  const list = screen.getByRole('region', { name: 'Game List', busy: true });
  const calendar = screen.getByRole('region', { name: 'Activity and Results' });
  const skeleton = '[data-slot=skeleton]';
  expect(calendar.querySelector(skeleton)).toBeTruthy();
  expect(list.querySelector(skeleton)).toBeTruthy();
  expect(container.textContent).not.toMatch(
    /0 Games|0 Active Days|No Matching Games|No Rated Standard Games/
  );
  const failed = monthData(undefined, 'Archive unavailable');
  archive.mockReturnValue(failed);
  rerender(<History />);
  expect(screen.getByRole('alert').textContent).toBe('Archive unavailable');
  expect(container.querySelector(skeleton)).toBeNull();
  expect(container.textContent).not.toMatch(/0 Games|0 Active Days/);
  fireEvent.click(screen.getByRole('button', { name: 'Try Again' }));
  expect(failed.retry).toHaveBeenCalledOnce();
  archive.mockReturnValue(monthData([]));
  rerender(<History />);
  expect(container.textContent).toMatch(
    /0 Games.*0 Active Days.*No Rated Standard Games/
  );
  expect(container.querySelector(skeleton)).toBeNull();
});

test('History keeps the longest win streak in both daily headers after a draw', () => {
  const games = Array.from({ length: 5 }, (_, i) => ({
    ...baseGame,
    id: String(i)
  }));
  games[0].outcome = 'draw';
  archive.mockReturnValue(monthData(games));
  render(<History />);
  expect(screen.getByText('4-game win streak')).toBeDefined();
  selectDay('September 30, 2025');
  change('Result', 'win');
  expect(screen.getByText('4-game win streak')).toBeDefined();
});

test('History applies the previous-month baseline to the month and keeps each day', () => {
  router.navigate('/history?username=rdefazio&month=2026-11&mode=blitz');
  let october = monthData();
  archive.mockImplementation((username, month) => {
    expect(username).toBe('rdefazio');

    return month === '2026-10'
      ? october
      : monthData(month === '2026-11' ? novemberRatings : []);
  });
  const { rerender } = render(<History />);
  expect(requestedMonths()).toStrictEqual(['2026-11', '2026-10']);
  expect(
    screen.getByTitle('Change from the rating at the end of the previous month')
  ).toBeDefined();
  const month = summary('November 2026');
  expect(month.textContent).toContain('Loading rating change');
  expect(month.textContent).not.toMatch(/Rapid -7|Rapid -12/);
  october = monthData([ratedGame(31, 1279)]);
  change('Result', 'loss');
  change('Color', 'white');
  change('Find Opponent', 'nobody');
  expect(month.textContent).toContain('Rapid -7');
  expect(screen.getByText(/No Matching Games/)).toBeDefined();
  expect(month.textContent).not.toContain('Rapid -12');

  // Restore the calendar dates before choosing a day.
  router.push = vi.fn();
  fireEvent.click(screen.getByRole('button', { name: 'Clear Filters' }));
  expect(router.push.mock.lastCall?.[0]).toStrictEqual({
    query: { username: 'rdefazio', month: '2026-11' }
  });
  router.navigate('/history?username=rdefazio&month=2026-11');
  rerender(<History />);
  selectDay('November 1, 2026');
  expect(summary('November 1, 2026').textContent).toContain('Rapid +5');
  archive.mockClear();
  selectDay('November 14, 2026');
  expect(requestedMonths()).toStrictEqual(['2026-11', null]);
  expect(
    screen.getByTitle('Change from the rating at the end of the previous day')
  ).toBeDefined();
  expect(summary('November 14, 2026').textContent).toContain('Rapid -8');
});

test('History leaves a format blank when the previous month has none and never requests before 2000-01', () => {
  const blitz = (id: string, day: number, rating: number) => ({
    ...baseGame,
    id,
    day,
    black: { username: 'Example', rating }
  });

  function renderMonth(
    monthKey: string,
    gamesFor: (month: string | null) => HistoryGame[]
  ) {
    router.navigate('/history?username=rdefazio&month=' + monthKey);
    archive
      .mockClear()
      .mockImplementation((_, month) => monthData(gamesFor(month)));
    const { unmount } = render(<History />);
    const text = screen.getByRole('region', { name: / Summary$/ }).textContent;
    unmount();

    return { requested: requestedMonths(), text };
  }

  const may = renderMonth('2026-05', month => {
    if (month === '2026-05')
      return [blitz('late', 20, 1200), blitz('early', 2, 1100)];

    if (month === '2026-04') return [];

    throw new Error('requested ' + month);
  });
  expect(may.requested).toStrictEqual(['2026-05', '2026-04']);
  expect(may.text).toMatch(
    /May 2026 Rating Change.*Rapid —.*Blitz —.*Bullet —/
  );
  expect(may.text).not.toMatch(/Blitz \+100|Blitz -100/);

  const first = renderMonth('2000-01', month => {
    if (month === '2000-01')
      return [blitz('late', 20, 1500), blitz('early', 2, 1400)];

    if (month === null) return [];

    throw new Error('requested ' + month);
  });
  expect(first.requested).toStrictEqual(['2000-01', null]);
  expect(first.text).toMatch(/January 2000 Rating Change.*Blitz —/);
  expect(first.text).not.toMatch(/Blitz \+100|Blitz -100/);
});

test('a selected date scopes the summary to that day and leaves other filters out', () => {
  const player = { username: 'Example', rating: 1542 };
  const dayGame = (id: string, rating: number) => ({
    ...baseGame,
    id,
    day: 4,
    white: { username: 'Chapaev136', rating: 1500 },
    black: { username: 'Example', rating },
    opening: 'Englund Gambit'
  });
  const other = {
    ...baseGame,
    day: 5,
    white: { username: 'Other', rating: 1400 },
    black: { ...player, rating: 1600 },
    opening: 'Italian Game'
  };
  const games: HistoryGame[] = [
    dayGame('1', 1530),
    dayGame('2', 1542),
    { ...other, id: '3' },
    { ...other, id: '4', mode: 'chess_rapid' },
    { ...other, id: '5', mode: 'chess_rapid' }
  ];
  let prior = monthData();
  archive.mockImplementation((_, month) =>
    month === '2025-08' ? prior : monthData(month ? games : undefined)
  );
  const { rerender } = render(<History />);
  selectDay('September 4, 2025');
  change('Result', 'loss');
  router.navigate('/history?username=example&month=2025-09&mode=rapid');
  rerender(<History />);
  const day = summary('September 4, 2025');
  expect(
    screen.getByTitle('Change from the rating at the end of the previous day')
  ).toBeDefined();
  expect(day.textContent).toContain('Loading rating change');
  expect(day.querySelector('[data-slot=skeleton]')).toBeTruthy();
  expect(day.textContent).not.toMatch(/Blitz -20|Blitz -12/);
  expect(day.textContent).toMatch(
    /Chapaev136.*2 Games.*Most Common Opening.*Englund Gambit.*2 Games/
  );
  expect(day.textContent).not.toMatch(
    /September 2025 Rating Change|Other|Italian Game|-70/
  );
  prior = monthData([
    {
      ...baseGame,
      day: 31,
      black: { username: 'Example', rating: 1550 },
      white: { username: 'August', rating: 1400 },
      opening: 'Vienna Game'
    }
  ]);
  rerender(<History />);
  expect(day.textContent).toContain('Blitz -20');
  expect(day.textContent).toContain('Rapid —');
  expect(day.textContent).not.toMatch(
    /Loading rating change|August|Vienna Game/
  );
  fireEvent.click(screen.getByRole('button', { name: 'Full Month' }));
  const month = summary('September 2025');
  expect(
    screen.getByTitle('Change from the rating at the end of the previous month')
  ).toBeDefined();
  expect(month.textContent).toContain('Blitz -20');
  expect(month.textContent).toContain('Rapid —');
  expect(month.textContent).toMatch(
    /Other.*3 Games.*Most Common Opening.*Italian Game.*3 Games/
  );
  expect(month.textContent).not.toMatch(
    /September 4, 2025 Rating Change|Blitz -70/
  );
});

test('monthly summary includes games outside the selected mode and hides for empty months', () => {
  router.navigate('/history?username=example&month=2025-09&mode=blitz');
  archive.mockReturnValue(
    monthData([baseGame, { ...baseGame, id: '2', mode: 'chess_rapid' }])
  );
  const { rerender } = render(<History />);
  expect(summary('September 2025').textContent).toMatch(
    /Opponent.*2 Games.*Sicilian Defense.*2 Games/
  );
  expect(screen.getByText('1–1 of 1 Game')).toBeDefined();
  archive.mockReturnValue(monthData([]));
  rerender(<History />);
  expect(screen.queryByText(/Rating Change/)).toBeNull();
});
