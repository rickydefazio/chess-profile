import { expect, test } from 'vitest';
import calculateRecent from '@/domain/performance';
import { DAY } from '@/domain/ratings';
import {
  ratingHistory,
  ratingMarkers,
  ratingSeries
} from '@/features/overview/ratingSeries';

const point = (day: number, rating: number) => ({ time: day * DAY, rating });

test('only all-time series include saved pages, oldest first, without mutating the cache', () => {
  const ratings = (day: number) => ({
    chess_bullet: [],
    chess_blitz: [point(day, 1200 + day)],
    chess_rapid: [point(day, 1800)]
  });
  const recent = {
    ...calculateRecent([], 'example', 4 * DAY),
    history: [
      { before: '2025-01', ratings: ratings(2) },
      { before: '2024-01' },
      { before: '2023-01', ratings: ratings(1) }
    ],
    ratings: ratings(3)
  };
  const original = structuredClone(recent);
  expect(ratingHistory(recent, 'chess_blitz', 'all')).toStrictEqual([
    point(1, 1201),
    point(2, 1202),
    point(3, 1203)
  ]);

  for (const period of ['7', '30', '90', '365'] as const) {
    expect(ratingHistory(recent, 'chess_blitz', period)).toStrictEqual([
      point(3, 1203)
    ]);
  }

  const series = ratingSeries(recent, 'chess_blitz', 'all', 1190);
  expect(series.change).toBe(-11);
  expect(series.ticks).toStrictEqual([DAY, 2 * DAY, 3 * DAY, 4 * DAY]);
  expect(recent).toStrictEqual(original);
});

test('markers keep the first tied extremes and omit flat or empty series', () => {
  const points = [1300, 1100, 1400, 1100, 1400].map((value, i) =>
    point(i, value)
  );
  expect(ratingMarkers(points)).toStrictEqual([
    { label: 'High', point: points[2] },
    { label: 'Low', point: points[1] }
  ]);
  expect(ratingMarkers([point(1, 900), point(2, 900)])).toStrictEqual([]);
  expect(ratingMarkers([])).toStrictEqual([]);
});

test('empty series have no ticks and long windows cap ticks at six intervals', () => {
  const recent = { ...calculateRecent([], 'example', 500 * DAY), history: [] };
  const empty = ratingSeries(recent, 'chess_bullet', '365');
  expect(empty.ticks).toStrictEqual([]);
  expect(empty.change).toBe(0);
  const flat = ratingSeries(recent, 'chess_bullet', '365', 1200);
  expect(flat.ticks.length).toBe(7);
  expect(flat.ticks[0]).toBe(135 * DAY);
  expect(flat.ticks.at(-1)).toBe(recent.timestamp);
});
