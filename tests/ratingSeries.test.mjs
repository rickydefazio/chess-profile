import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadTs } from './helpers.mjs';

const { ratingHistory, ratingMarkers, ratingSeries } = loadTs(
  'src/features/overview/ratingSeries.ts'
);
const { DAY } = loadTs('src/domain/ratings.ts');
const point = (day, rating) => ({ time: day * DAY, rating });

test('only all-time series include saved pages, oldest first, without mutating the cache', () => {
  const ratings = day => ({
    chess_blitz: [point(day, 1200 + day)],
    chess_rapid: [point(day, 1800)]
  });
  const recent = {
    history: [{ ratings: ratings(2) }, {}, { ratings: ratings(1) }],
    ratings: ratings(3),
    timestamp: 4 * DAY
  };
  const original = structuredClone(recent);
  assert.deepEqual(ratingHistory(recent, 'chess_blitz', 'all'), [
    point(1, 1201),
    point(2, 1202),
    point(3, 1203)
  ]);

  for (const period of ['7', '30', '90', '365']) {
    assert.deepEqual(ratingHistory(recent, 'chess_blitz', period), [
      point(3, 1203)
    ]);
  }

  const series = ratingSeries(recent, 'chess_blitz', 'all', 1190);
  assert.equal(series.change, -11);
  assert.deepEqual(series.ticks, [DAY, 2 * DAY, 3 * DAY, 4 * DAY]);
  assert.deepEqual(recent, original);
});

test('markers keep the first tied extremes and omit flat or empty series', () => {
  const points = [1300, 1100, 1400, 1100, 1400].map((value, i) =>
    point(i, value)
  );
  assert.deepEqual(ratingMarkers(points), [
    { label: 'High', point: points[2] },
    { label: 'Low', point: points[1] }
  ]);
  assert.deepEqual(ratingMarkers([point(1, 900), point(2, 900)]), []);
  assert.deepEqual(ratingMarkers([]), []);
});

test('empty series have no ticks and long windows cap ticks at six intervals', () => {
  const recent = { timestamp: 500 * DAY, ratings: { chess_bullet: [] } };
  const empty = ratingSeries(recent, 'chess_bullet', '365');
  assert.deepEqual(empty.ticks, []);
  assert.equal(empty.change, 0);
  const flat = ratingSeries(recent, 'chess_bullet', '365', 1200);
  assert.equal(flat.ticks.length, 7);
  assert.equal(flat.ticks[0], 135 * DAY);
  assert.equal(flat.ticks.at(-1), recent.timestamp);
});
