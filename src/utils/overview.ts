import type {
  OverviewMode,
  RecentPeriod,
  RecordsByMode,
  TimePeriod
} from '@/types/domain';
import normalizeUsername from '@/domain/username';
import { calculatePerformance } from '@/domain/statistics';
import { parseGameMode, isGameMode, gameModeSlug } from '@/domain/modes';

export const FORMAT_NOTE =
  'Ratings and win streak are independent of the date filter.';

export const OVERVIEW_PERIODS = [
  ['all', 'All Time'],
  ['7', 'Last 7 Days'],
  ['30', 'Last 30 Days'],
  ['90', 'Last 90 Days'],
  ['365', 'Last Year']
] as const satisfies readonly (readonly [TimePeriod, string])[];

const RECENT_PERIODS: readonly RecentPeriod[] = ['7', '30', '90', '365'];

export function overviewSelection(query: Record<string, unknown>): {
  username: string;
  mode: OverviewMode;
  period: TimePeriod;
} {
  const username =
    typeof query.username === 'string' ? normalizeUsername(query.username) : '';
  const rawMode =
    typeof query.mode === 'string' ? query.mode.toLowerCase() : '';
  const mode: OverviewMode =
    rawMode === 'puzzles' ? 'puzzles' : (parseGameMode(rawMode) ?? 'all');
  const rawPeriod = typeof query.period === 'string' ? query.period : '';
  const period: TimePeriod =
    mode === 'puzzles'
      ? 'all'
      : (RECENT_PERIODS.find(value => value === rawPeriod) ?? 'all');
  return { username, mode, period };
}

export function defaultPeriod(
  mode: OverviewMode,
  year?: RecordsByMode
): TimePeriod {
  if (!year || mode === 'puzzles') return '365';
  const records = mode === 'all' ? year : { [mode]: year[mode] };
  return calculatePerformance(records).totalGames === 0 ? 'all' : '365';
}

export function overviewUrl(
  username = '',
  mode?: OverviewMode,
  period: TimePeriod = 'all'
) {
  const name = normalizeUsername(username);
  if (!name) return '/';
  const params = new URLSearchParams({ username: name });
  // A username alone requests automatic filters. Keep explicit All + All Time distinct.
  if (mode && (mode !== 'all' || period === 'all'))
    params.set('mode', isGameMode(mode) ? gameModeSlug(mode) : mode);
  if (mode !== 'puzzles' && period !== 'all') params.set('period', period);
  return '/?' + params;
}
