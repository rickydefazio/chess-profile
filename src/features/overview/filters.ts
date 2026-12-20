import type { OverviewMode, RecordsByMode, TimePeriod } from '@/types/domain';
import { calculatePerformance } from '@/domain/statistics';

export const FORMAT_NOTE =
  'Ratings and win streak are independent of the date filter.';

export const OVERVIEW_PERIODS = [
  ['all', 'All Time'],
  ['7', 'Last 7 Days'],
  ['30', 'Last 30 Days'],
  ['90', 'Last 90 Days'],
  ['365', 'Last Year']
] as const satisfies readonly (readonly [TimePeriod, string])[];

export function defaultPeriod(
  mode: OverviewMode,
  year?: RecordsByMode
): TimePeriod {
  if (!year || mode === 'puzzles') return '365';

  const records = mode === 'all' ? year : { [mode]: year[mode] };

  return calculatePerformance(records).totalGames === 0 ? 'all' : '365';
}
