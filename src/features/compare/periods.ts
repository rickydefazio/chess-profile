export const COMPARE_PERIODS = [
  [30, 'Last 30 Days'],
  [90, 'Last 90 Days'],
  ['6m', 'Last 6 Months'],
  ['1y', 'Last Year']
] as const;
export type Period = (typeof COMPARE_PERIODS)[number][0];

const periodKey = 'chess-profile:compare-period';

export function readComparePeriod(): Period {
  try {
    const saved = window.sessionStorage.getItem(periodKey);

    return (
      COMPARE_PERIODS.find(([value]) => String(value) === saved)?.[0] ?? 90
    );
  } catch {
    return 90;
  }
}

export function rememberComparePeriod(period: Period) {
  try {
    window.sessionStorage.setItem(periodKey, String(period));
  } catch {
    // The current comparison still works when storage is blocked.
  }
}
