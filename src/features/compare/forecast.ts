import { validRating } from '@/domain/ratings';

export function calculateMatchForecast(a?: number, b?: number) {
  if (!validRating(a) || !validRating(b)) return null;

  const tenths = Math.round(100 / (1 + 10 ** ((b - a) / 400)));

  return [tenths / 10, (100 - tenths) / 10] as const;
}
