import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import calculateRecent from '@/domain/performance';
import { DAY } from '@/domain/ratings';
import RatingChart from '@/features/overview/components/RatingChart';
import type { RatingPage, RatingPoint, TimePeriod } from '@/types/domain';
import { profile } from '../../fixtures/profile';

const asOf = Date.UTC(2026, 0, 5, 12) / 1000;
const point = (daysAgo: number, rating: number) => ({
  time: asOf - daysAgo * DAY,
  rating
});
const summary = calculateRecent([], 'example', asOf);

function chart(
  points: RatingPoint[],
  period: TimePeriod = '7',
  currentRating?: number,
  history: RatingPage[] = []
) {
  return (
    <RatingChart
      profile={profile('example').profile}
      mode='chess_rapid'
      period={period}
      currentRating={currentRating}
      recent={{
        ...summary,
        history,
        ratings: { ...summary.ratings, chess_rapid: points }
      }}
    />
  );
}

test('rating chart shows changes and flat lines, keeping the empty state for unrated modes', () => {
  const { container, rerender } = render(
    chart([point(1, 1200), point(0, 1250)])
  );
  expect(
    screen.getByRole('heading', { name: 'Rating History', level: 2 })
  ).toBeDefined();
  expect(container.querySelector('[data-slot=chart]')).toBeTruthy();
  expect(screen.getByText('+50 Points')).toBeDefined();
  expect(screen.getByText('1,200 → 1,250')).toBeDefined();
  rerender(chart([point(1, 1250), point(0, 1200)]));
  expect(screen.getByText('-50 Points')).toBeDefined();
  rerender(chart([point(0, 1250)]));
  expect(screen.getByText('1,250 → 1,250')).toBeDefined();
  rerender(chart([], '7', 1700));
  expect(container.querySelector('[data-slot=chart]')).toBeTruthy();
  expect(screen.getByText('1,700 → 1,700')).toBeDefined();
  expect(screen.getByText('0 Points')).toBeDefined();
  rerender(chart([]));
  expect(screen.getByText(/No Rating Available for This Format/)).toBeDefined();
});

test('rating markers show the first high and low in the selected chart period', () => {
  const ratings = [
    point(20, 1600),
    point(10, 1100),
    point(8, 1300),
    point(5, 1450),
    point(3, 1200),
    point(1, 1450)
  ];
  const { rerender } = render(chart(ratings));

  function expectMarker(
    labelName: 'High' | 'Low',
    { time, rating }: RatingPoint,
    date: string,
    position: 'left' | 'right'
  ) {
    const value = rating.toLocaleString('en-US');
    const marker = screen.getByRole('img', {
      name: new RegExp(`^${labelName} Rating ${value} on ${date}`)
    });
    expect(marker.getAttribute('x')).toBe(String(time));
    expect(marker.getAttribute('y')).toBe(String(rating));
    const label = screen.getByText(value, {
      selector: 'text[aria-hidden=true] tspan'
    }).parentElement!;
    expect(label.getAttribute('text-anchor')).toBe(
      position === 'right' ? 'start' : 'end'
    );
    const x = Number(label.getAttribute('x'));
    const center = Number(marker.getAttribute('cx'));

    if (position === 'right') expect(x).toBeGreaterThan(center);
    else expect(x).toBeLessThan(center);
  }

  expectMarker('High', point(5, 1450), 'Dec 31, 2025', 'right');
  expectMarker('Low', point(3, 1200), 'Jan 2, 2026', 'left');
  rerender(chart(ratings, '30'));
  expectMarker('High', point(30, 1600), 'Dec 6, 2025', 'right');
  expectMarker('Low', point(10, 1100), 'Dec 26, 2025', 'left');
  rerender(chart([point(3, 1300)]));
  expect(screen.queryAllByRole('img')).toHaveLength(0);
  rerender(chart([]));
  expect(screen.queryAllByRole('img')).toHaveLength(0);
});

test('all-time charts render cached ratings oldest first and keep shorter windows independent', () => {
  const page = (before: string, daysAgo: number, rating: number) => ({
    before,
    ratings: { ...summary.ratings, chess_rapid: [point(daysAgo, rating)] }
  });
  const history = [page('2025-01', 400, 1200), page('2024-01', 800, 1000)];
  const { rerender } = render(chart([], 'all', 1300, history));
  expect(screen.getByText('1,000 → 1,300')).toBeDefined();
  expect(screen.getByText('+300 Points')).toBeDefined();
  rerender(chart([], '7', 1300, history));
  expect(screen.getByText('1,300 → 1,300')).toBeDefined();
  expect(history[0].before).toBe('2025-01');
});
