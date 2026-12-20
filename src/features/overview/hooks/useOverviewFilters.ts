import { useRouter } from 'next/router';
import { useEffect, useRef } from 'react';
import { isGameMode } from '@/domain/modes';
import type { OverviewMode, PlayerData, TimePeriod } from '@/types/domain';
import { defaultPeriod, OVERVIEW_PERIODS } from '@/features/overview/filters';
import { overviewSelection, overviewUrl } from '@/features/overview/routing';
import useRecentPerformance from '@/features/overview/hooks/useRecentPerformance';

const options = { shallow: true, scroll: false };

export default function useOverviewFilters(
  username: string,
  player?: PlayerData
) {
  const router = useRouter();
  const selection = overviewSelection(router.query);
  const routeUsername = selection.username || username;
  const bestRating = player?.stats.calculatedStats?.bestRating ?? null;
  // Older shared links omit All or All Time, so either filter pins the view.
  const automatic = router.query.mode == null && router.query.period == null;
  const selectedMode = automatic ? (bestRating?.type ?? 'all') : selection.mode;

  const performance = useRecentPerformance(
    { username, joined: player?.profile.joined },
    !!player &&
      isGameMode(selectedMode) &&
      (automatic
        ? data => defaultPeriod(selectedMode, data.periods['365']) === 'all'
        : selection.period === 'all'),
    selectedMode !== 'puzzles'
  );
  const selectedPeriod = automatic
    ? defaultPeriod(selectedMode, performance.data?.periods['365'])
    : selection.period;
  const lastGamePeriod = useRef<TimePeriod>('all');
  useEffect(() => {
    if (selectedMode !== 'puzzles') lastGamePeriod.current = selectedPeriod;
  }, [selectedMode, selectedPeriod]);

  const pending = !player || (automatic && !performance.data);
  const canonical = overviewUrl(routeUsername, selectedMode, selectedPeriod);

  useEffect(() => {
    if (
      !pending &&
      router.isReady &&
      router.pathname === '/' &&
      router.asPath !== canonical
    ) {
      void router.replace(canonical, undefined, options);
    }
  }, [router, canonical, pending]);

  const shareUrl = pending
    ? overviewUrl(player?.profile.username)
    : overviewUrl(player.profile.username, selectedMode, selectedPeriod);

  function navigate(mode: OverviewMode, period: TimePeriod) {
    const url = overviewUrl(routeUsername, mode, period);

    if (url !== router.asPath) void router.push(url, undefined, options);
  }

  function selectMode(mode: OverviewMode) {
    navigate(
      mode,
      selectedMode === 'puzzles' ? lastGamePeriod.current : selectedPeriod
    );
  }

  function selectPeriod(value: string) {
    const period = OVERVIEW_PERIODS.find(([key]) => key === value);

    if (period) navigate(selectedMode, period[0]);
  }

  return {
    selectedMode,
    selectedPeriod,
    selectMode,
    selectPeriod,
    shareUrl,
    performance
  };
}
