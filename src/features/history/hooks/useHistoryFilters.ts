import { defaults, type Filters } from '@/features/history/filters';
import { historyQuery, historySelection } from '../routing';
import { DateTime } from 'luxon';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

const options = { shallow: true, scroll: false };

export default function useHistoryFilters() {
  const router = useRouter();
  const current = DateTime.utc().startOf('month');
  const { month: monthKey, mode } = historySelection(
    router.query,
    current.toFormat('yyyy-MM')
  );
  const month = DateTime.fromISO(monthKey, { zone: 'utc', locale: 'en-US' });
  const [previous, setPrevious] = useState({ monthKey, mode });
  const [filters, setFilters] = useState<Omit<Filters, 'mode'>>(defaults);
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState<string>();

  useEffect(() => {
    const query = historyQuery(router.query, monthKey, mode);

    if (router.query.month !== monthKey || router.query.mode !== query.mode)
      void router.replace({ query }, undefined, options);
  }, [router, monthKey, mode]);

  function navigate(nextMonth: string, nextMode: Filters['mode']) {
    const query = historyQuery(router.query, nextMonth, nextMode);
    void router.push({ query }, undefined, options);
  }

  // Back and Forward can also change the month or mode.
  if (previous.monthKey !== monthKey || previous.mode !== mode) {
    setPrevious({ monthKey, mode });

    if (previous.monthKey !== monthKey) setFilters({ ...filters, day: null });

    changePage(0);
  }

  function changePage(index: number) {
    setPage(index);
    setExpanded(undefined);
  }

  function update(changes: Partial<Omit<Filters, 'mode'>>) {
    setFilters({ ...filters, ...changes });
    changePage(0);
  }

  function clearFilters() {
    update(defaults);

    if (mode !== 'all') navigate(monthKey, 'all');
  }

  return {
    current,
    month,
    monthKey,
    filters: { ...filters, mode },
    update,
    changeMode: (next: Filters['mode']) => navigate(monthKey, next),
    changeMonth: (next: DateTime) => navigate(next.toFormat('yyyy-MM'), mode),
    list: {
      page,
      changePage,
      expanded,
      toggleGame: (id: string) => setExpanded(expanded === id ? undefined : id),
      clearFilters
    }
  };
}
