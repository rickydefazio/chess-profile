import type { OverviewMode, RecentPeriod, TimePeriod } from '@/types';
import cleanUsername from './cleanUsername';
import { GAME_TYPES } from './isGameType';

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
    typeof query.username === 'string' ? cleanUsername(query.username) : '';
  const rawMode =
    typeof query.mode === 'string' ? query.mode.toLowerCase() : '';
  const mode: OverviewMode =
    rawMode === 'puzzles'
      ? 'puzzles'
      : (GAME_TYPES.find(type => type.slice(6) === rawMode) ?? 'all');
  const rawPeriod = typeof query.period === 'string' ? query.period : '';
  const period: TimePeriod =
    mode === 'puzzles'
      ? 'all'
      : (RECENT_PERIODS.find(value => value === rawPeriod) ?? 'all');
  return { username, mode, period };
}

export function overviewUrl(
  username = '',
  mode: OverviewMode = 'all',
  period: TimePeriod = 'all'
) {
  const name = cleanUsername(username);
  if (!name) return '/';
  const params = new URLSearchParams({ username: name });
  if (mode !== 'all')
    params.set('mode', mode.startsWith('chess_') ? mode.slice(6) : mode);
  if (mode !== 'puzzles' && period !== 'all') params.set('period', period);
  return '/?' + params;
}
