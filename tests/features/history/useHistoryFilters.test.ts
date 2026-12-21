import { act, renderHook } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import useHistoryFilters from '@/features/history/hooks/useHistoryFilters';
import { createRouter } from '../../fixtures/router';

let router: ReturnType<typeof createRouter>;
vi.mock('next/router', () => ({ useRouter: () => router }));

test('History resets the list on filter and route changes, keeping the day until the month changes', () => {
  router = createRouter('/history?username=example&month=2025-09');
  const { result, rerender } = renderHook(useHistoryFilters);

  function expandOnSecondPage() {
    act(() => result.current.list.toggleGame('first'));
    act(() => result.current.list.changePage(1));
    expect(result.current.list.page).toBe(1);
    expect(result.current.list.expanded).toBeUndefined();
    act(() => result.current.list.toggleGame('game'));
    expect(result.current.list.expanded).toBe('game');
  }

  function checkReset(day: number | null) {
    const { filters, list } = result.current;
    expect(list.page).toBe(0);
    expect(list.expanded).toBeUndefined();
    expect(filters.day).toBe(day);
  }

  expandOnSecondPage();
  act(() => result.current.update({ day: 4 }));
  checkReset(4);
  expandOnSecondPage();
  act(() => result.current.update({ term: 'rival' }));
  checkReset(4);
  expandOnSecondPage();
  router = createRouter('/history?username=example&month=2025-09&mode=rapid');
  rerender();
  checkReset(4);
  expandOnSecondPage();
  router = createRouter('/history?username=example&month=2025-08&mode=rapid');
  rerender();
  checkReset(null);
  expect(result.current.filters.term).toBe('rival');
});
