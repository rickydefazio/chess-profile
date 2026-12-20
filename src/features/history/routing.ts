import type { ParsedUrlQuery } from 'node:querystring';
import { parseGameMode, gameModeSlug } from '@/domain/modes';
import { ARCHIVE_MONTH } from '@/domain/ratingPages';
import { defaults, type Filters } from './filters';

export function historySelection(query: ParsedUrlQuery, current: string) {
  const { month, mode } = query;
  const slug = typeof mode === 'string' ? mode.toLowerCase() : '';

  return {
    month:
      typeof month === 'string' && ARCHIVE_MONTH.test(month) && month <= current
        ? month
        : current,
    mode: parseGameMode(slug) ?? defaults.mode
  };
}

export function historyQuery(
  query: ParsedUrlQuery,
  month: string,
  mode: Filters['mode']
) {
  const next: ParsedUrlQuery = { ...query, month };

  if (mode === 'all') delete next.mode;
  else next.mode = gameModeSlug(mode);

  return next;
}
