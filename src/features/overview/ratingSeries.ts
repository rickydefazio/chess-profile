import { DAY, ratingTimeline } from '@/domain/ratings';
import type {
  GameMode,
  PlayerPerformance,
  RatingPoint,
  TimePeriod
} from '@/types/domain';

export function ratingHistory(
  recent: PlayerPerformance,
  mode: GameMode,
  period: TimePeriod
) {
  return period === 'all'
    ? [
        ...recent.history
          .slice()
          .reverse()
          .flatMap(page => page.ratings?.[mode] ?? []),
        ...recent.ratings[mode]
      ]
    : recent.ratings[mode];
}

export function ratingMarkers(points: RatingPoint[]) {
  const first = points[0];
  let high = first;
  let low = first;

  for (const point of points) {
    if (point.rating > high.rating) high = point;

    if (point.rating < low.rating) low = point;
  }

  return high === low
    ? []
    : [
        { label: 'High', point: high },
        { label: 'Low', point: low }
      ];
}

export function ratingSeries(
  recent: PlayerPerformance,
  mode: GameMode,
  period: TimePeriod,
  currentRating?: number,
  joined?: number
) {
  const points = ratingTimeline(
    ratingHistory(recent, mode, period),
    period,
    recent.timestamp,
    currentRating,
    joined
  );
  const first = points[0];
  const last = points[points.length - 1];
  const change = first ? last.rating - first.rating : 0;
  const span = first ? last.time - first.time : 0;
  const intervals = Math.min(6, Math.floor(span / DAY));
  const ticks =
    intervals > 0
      ? Array.from({ length: intervals + 1 }, (_, i) =>
          i === intervals ? last.time : first.time + (span * i) / intervals
        )
      : [];

  return {
    points,
    first,
    last,
    change,
    span,
    ticks,
    markers: ratingMarkers(points)
  };
}
