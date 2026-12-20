import type { RatingPoint, TimePeriod } from '@/types/domain';

export const DAY = 86400;

// Keep the last recorded rating on each active UTC day.
export function dailyRatings(points: RatingPoint[]) {
  return points.filter(
    (point, i) =>
      Math.floor(point.time / DAY) !== Math.floor(points[i + 1]?.time / DAY)
  );
}

export function ratingTimeline(
  history: RatingPoint[],
  period: TimePeriod,
  now: number,
  currentRating?: number,
  joined?: number
): RatingPoint[] {
  const start =
    period === 'all'
      ? Math.min(history[0]?.time ?? joined ?? now - 365 * DAY, now - DAY)
      : now - Number(period) * DAY;
  const selected = history.filter(
    point => point.time >= start && point.time <= now
  );
  const games = period === '7' ? selected : dailyRatings(selected);
  const prior = history.findLast(point => point.time < start)?.rating;
  const current = validRating(currentRating) ? currentRating : undefined;

  // The profile is authoritative for the rating held since the last game.
  if (games.length && current !== undefined) {
    const last = games.length - 1;
    games[last] = { ...games[last], rating: current };
  }

  const opening = games.length
    ? (prior ?? games[0].rating)
    : (current ?? prior);

  if (opening === undefined) return [];

  const points: RatingPoint[] = [];
  let rating = opening;
  let time = start;

  for (const game of games) {
    if (time < game.time) points.push({ time, rating });

    // Carry the previous rating through inactive days so a later game
    // doesn't draw a gradual change across the whole gap.
    while (time + DAY < game.time) {
      time += DAY;
      points.push({ time, rating });
    }

    time = game.time;
    rating = game.rating;
  }

  while (time < now) {
    points.push({ time, rating });
    time += DAY;
  }

  points.push({ time: now, rating });

  return points;
}

export function validRating(value?: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}
