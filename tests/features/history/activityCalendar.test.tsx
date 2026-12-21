import { fireEvent, render, screen } from '@testing-library/react';
import { DateTime } from 'luxon';
import { expect, test, vi } from 'vitest';
import ActivityCalendar from '@/features/history/components/ActivityCalendar';
import { defaults, selectGames } from '@/features/history/filters';
import { breakdown } from '@/features/history/summary';
import { baseGame } from '../../fixtures/historyGame';

function calendarProps() {
  return {
    status: 'ready' as const,
    current: DateTime.utc(2026, 12),
    open: true,
    selectDay: vi.fn(),
    changeMonth: vi.fn(),
    day: null,
    daily: new Map<number, (typeof baseGame)[]>(),
    period: []
  };
}

test('a filtered-out day has zero counts, dashes, and an enabled date to clear it', () => {
  const filters = { ...defaults, day: 30, term: 'Example' };
  const selection = selectGames([baseGame], filters, 0);
  expect(selection.daily.size).toBe(0);
  expect(selection.total).toBe(0);
  expect(breakdown(selection.period)).toStrictEqual([
    { outcome: 'win', count: 0, rate: '—' },
    { outcome: 'draw', count: 0, rate: '—' },
    { outcome: 'loss', count: 0, rate: '—' }
  ]);
  const props = calendarProps();
  render(
    <ActivityCalendar
      {...props}
      {...selection}
      month={DateTime.utc(2026, 11)}
      day={30}
    />
  );
  const selected = screen.getByRole<HTMLButtonElement>('button', {
    name: 'November 30, 2026 · 0 Games'
  });
  expect(selected.getAttribute('aria-pressed')).toBe('true');
  expect(selected.disabled).toBe(false);
  expect(
    screen.getByRole<HTMLButtonElement>('button', {
      name: 'November 29, 2026 · 0 Games'
    }).disabled
  ).toBe(true);
  expect(screen.getAllByText('—')).toHaveLength(3);
  fireEvent.click(selected);
  expect(props.selectDay).toHaveBeenCalledWith(null);
});

test('This Month is available only for months before the current UTC month', () => {
  const current = DateTime.utc(2027, 1);
  const props = { ...calendarProps(), current };
  const { rerender } = render(
    <ActivityCalendar
      {...props}
      month={current.minus({ months: 1 })}
    />
  );
  const button = screen.getByRole('button', { name: 'This Month' });
  expect(button.title).toBe('This Month');
  fireEvent.click(button);
  expect(props.changeMonth).toHaveBeenCalledWith(current);

  for (const month of [DateTime.utc(2027, 1), current.plus({ months: 1 })]) {
    rerender(
      <ActivityCalendar
        {...props}
        month={month}
      />
    );
    expect(screen.queryByText('This Month')).toBeNull();
  }
});

test('calendar starts on Sunday and positions the first day in the correct column', () => {
  for (const [month, column] of [
    [11, 1],
    [8, 7],
    [12, 3]
  ]) {
    const { unmount } = render(
      <ActivityCalendar
        {...calendarProps()}
        month={DateTime.utc(2026, month)}
        daily={new Map([[1, [baseGame]]])}
        period={[baseGame]}
      />
    );
    expect(
      screen.getAllByText(/^(Su|Mo|Tu|We|Th|Fr|Sa)$/).map(el => el.textContent)
    ).toStrictEqual(['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']);
    expect(
      screen.getByRole('button', { name: / 1, 2026 · 1 Game$/ }).style
        .gridColumnStart
    ).toBe(String(column));
    unmount();
  }
});
