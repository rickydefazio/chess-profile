import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import useRecentPerformance from '@/features/overview/hooks/useRecentPerformance';
import type {
  PlayerData,
  GameModeStats,
  GameMode,
  WinStreak,
  RecordsByMode,
  TimePeriod
} from '@/types/domain';
import {
  calculatePerformance,
  getHighestPeakRating
} from '@/domain/statistics';
import { gameModeLabel, isGameMode, GAME_MODES } from '@/domain/modes';
import {
  defaultPeriod,
  FORMAT_NOTE,
  OVERVIEW_PERIODS
} from '@/features/overview/filters';
import { overviewSelection, overviewUrl } from '@/features/overview/routing';
import { DAY } from '@/domain/ratings';
import {
  CalendarDays,
  ChartArea,
  ChartNoAxesColumn,
  ChevronDown,
  Flame,
  Percent,
  Swords,
  Timer,
  Trophy
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import { useEffect, useRef } from 'react';
import Metric from './Metric';
import ModeSelector, { modeIcons, type OverviewMode } from '@/components/ModeSelector';
import PerformanceBreakdown from './PerformanceBreakdown';
import ProfileHeader from './ProfileHeader';
import ProfileSkeleton, { ChartSkeleton } from './ProfileSkeleton';
import { Skeleton } from '@/components/ui/skeleton';

function formatPeak(best: GameModeStats['best'] | null, mode?: GameMode) {
  if (best?.rating == null) return 'No Peak Recorded';
  const peak = mode
    ? gameModeLabel(mode)
    : `Peak ${best.rating.toLocaleString('en-US')}`;
  if (!best.date) return peak;
  const date = new Date(best.date * 1000);
  if (Number.isNaN(date.getTime())) return peak;
  const month = date.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC'
  });
  return `${peak} · ${month}`;
}

const ordinals = new Intl.PluralRules('en-US', { type: 'ordinal' });
const suffixes: Record<string, string> = { one: 'st', two: 'nd', few: 'rd' };

function formatStreakStart(streak?: WinStreak | null) {
  if (!streak) return 'Unavailable';
  if (streak.current === 0) return 'No Active Streak';
  if (!streak.since) return;
  const date = new Date(streak.since * 1000);
  if (Number.isNaN(date.getTime())) return;
  const month = date.toLocaleDateString('en-US', {
    month: 'short',
    timeZone: 'UTC'
  });
  const day = date.getUTCDate();
  const suffix = suffixes[ordinals.select(day)] ?? 'th';
  return `Since ${month} ${day}${suffix}, ${date.getUTCFullYear()}`;
}

function formatGamesPerDay(
  games: number,
  period: TimePeriod,
  timestamp: number,
  joined?: number
) {
  let days = Number(period);
  if (period === 'all') {
    if (!joined || !timestamp || joined > timestamp) return 'All Time';
    days = Math.max(1, (timestamp - joined) / DAY);
  }
  const average = games / days;
  if (average > 0 && average < 0.05) return '<0.1 Per Day';
  return `${average.toFixed(1)} Per Day`;
}

function RatingPlaceholder({ retry }: { retry?: () => void }) {
  return (
    <Card
      role='region'
      aria-label='Rating History'
      className='gap-3 rounded-2xl bg-panel p-3 sm:gap-5 sm:p-6'
    >
      <div className='h-12'>
        <h2 className='text-lg font-semibold tracking-tight'>Rating History</h2>
        {!retry && <Skeleton className='mt-1 h-3 w-40' />}
      </div>
      {retry ? (
        <div className='flex h-48 items-center justify-center gap-2 text-sm sm:h-60'>
          <span role='alert'>Rating History Is Unavailable.</span>
          <Button size='sm' variant='outline' onClick={retry}>
            Try Again
          </Button>
        </div>
      ) : (
        <div role='status'>
          <span className='sr-only'>Loading rating history…</span>
          <ChartSkeleton />
        </div>
      )}
    </Card>
  );
}

const RatingChart = dynamic(() => import('./RatingChart'), {
  loading: () => <RatingPlaceholder />
});

const options = { shallow: true, scroll: false };

export default function ProfileCard({
  username,
  player
}: {
  username: string;
  player?: PlayerData;
}) {
  const router = useRouter();
  const selection = overviewSelection(router.query);
  const routeUsername = selection.username || username;
  const bestRating = player?.stats.calculatedStats?.bestRating ?? null;
  // Older shared links omit All or All Time, so either filter pins the view.
  const automatic = router.query.mode == null && router.query.period == null;
  const selectedMode = automatic ? (bestRating?.type ?? 'all') : selection.mode;

  const {
    data: recentPerformance,
    loadingOlder,
    error: historyError,
    retry
  } = useRecentPerformance(
    { username, joined: player?.profile.joined },
    !!player &&
      isGameMode(selectedMode) &&
      (automatic
        ? data => defaultPeriod(selectedMode, data.periods['365']) === 'all'
        : selection.period === 'all'),
    selectedMode !== 'puzzles'
  );
  const selectedPeriod = automatic
    ? defaultPeriod(selectedMode, recentPerformance?.periods['365'])
    : selection.period;
  const lastGamePeriod = useRef<TimePeriod>('all');
  useEffect(() => {
    if (selectedMode !== 'puzzles') lastGamePeriod.current = selectedPeriod;
  }, [selectedMode, selectedPeriod]);

  const pending = !player || (automatic && !recentPerformance);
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

  if (!player) return <ProfileSkeleton />;

  const { profile, stats, timestamp } = player;
  const shareUrl = pending
    ? overviewUrl(profile.username)
    : overviewUrl(profile.username, selectedMode, selectedPeriod);

  function navigate(mode: OverviewMode, period: TimePeriod) {
    const url = overviewUrl(routeUsername, mode, period);
    if (url !== router.asPath) void router.push(url, undefined, options);
  }

  const header = (
    <>
      <ProfileHeader profile={profile} shareUrl={shareUrl} />
      <div className='flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'>
        <ModeSelector
          aria-label='Game Format'
          includePuzzles
          value={selectedMode}
          onValueChange={mode =>
            navigate(
              mode,
              selectedMode === 'puzzles'
                ? lastGamePeriod.current
                : selectedPeriod
            )
          }
        />
        {selectedMode !== 'puzzles' && (
          <label className='relative flex items-center'>
            <CalendarDays className='pointer-events-none absolute left-3 size-4 text-secondary' />
            <select
              aria-label='Time Period'
              className='h-11 w-full cursor-pointer appearance-none rounded-xl border bg-panel pr-9 pl-10 text-sm font-medium hover:border-secondary/50 focus-visible:outline-2 focus-visible:outline-ring'
              value={selectedPeriod}
              onChange={event => {
                const period = OVERVIEW_PERIODS.find(
                  ([key]) => key === event.target.value
                );
                if (period) navigate(selectedMode, period[0]);
              }}
            >
              {OVERVIEW_PERIODS.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown className='pointer-events-none absolute right-3 size-4' />
          </label>
        )}
      </div>
    </>
  );

  if (selectedMode === 'puzzles') {
    const highest = stats.tactics?.highest;
    const best = stats.puzzleRush?.best;
    const attempts = best?.totalAttempts;
    return (
      <div className='space-y-3 sm:space-y-5'>
        {header}
        <section
          aria-label='Puzzle Statistics'
          className='grid grid-cols-2 gap-2 sm:gap-4 max-[380px]:[&_svg]:hidden'
        >
          <Metric
            label='Highest Rated'
            value={highest?.rating?.toLocaleString('en-US') ?? '—'}
            detail={
              highest?.date
                ? new Date(highest.date * 1000).toLocaleDateString('en-US', {
                    dateStyle: 'medium',
                    timeZone: 'UTC'
                  })
                : undefined
            }
            icon={Trophy}
            color='text-secondary'
          />
          <Metric
            label='Best Puzzle Rush'
            value={best?.score?.toLocaleString('en-US') ?? '—'}
            detail={
              attempts == null
                ? undefined
                : `${attempts} ${attempts === 1 ? 'Attempt' : 'Attempts'}`
            }
            icon={Timer}
            color='text-accent'
          />
        </section>
      </div>
    );
  }

  const periodStats: RecordsByMode =
    selectedPeriod === 'all'
      ? stats
      : (recentPerformance?.periods[selectedPeriod] ?? {});
  const filteredRecords: RecordsByMode =
    selectedMode === 'all'
      ? periodStats
      : { [selectedMode]: periodStats[selectedMode] };
  const performanceReady = selectedPeriod === 'all' || !!recentPerformance;
  const loadingPerformance = !performanceReady && !historyError;
  const performance = performanceReady
    ? calculatePerformance(filteredRecords)
    : null;
  const modeStats = selectedMode === 'all' ? undefined : stats[selectedMode];
  const rating = modeStats?.last.rating;
  const peak = selectedMode === 'all' ? getHighestPeakRating(stats) : null;
  const loadingStreak = !recentPerformance && !historyError;
  const winStreak =
    selectedMode === 'all'
      ? null
      : recentPerformance?.winStreaks?.[selectedMode];

  return (
    <div className='space-y-3 sm:space-y-5'>
      {header}
      <section
        aria-label='Player Statistics'
        className='grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-4'
      >
        {selectedMode === 'all' ? (
          <>
            <Metric
              label='Peak Rating'
              value={peak?.rating.toLocaleString('en-US') ?? '—'}
              detail={formatPeak(peak, peak?.type)}
              icon={Trophy}
              color='text-secondary'
            />
            <Metric
              label='Top Format'
              value={bestRating ? gameModeLabel(bestRating.type) : '—'}
              detail={
                bestRating
                  ? `Current Rating ${bestRating.rating.toLocaleString('en-US')}`
                  : 'No Rating Recorded'
              }
              icon={bestRating ? modeIcons[bestRating.type] : modeIcons.all}
              color='text-accent'
            />
          </>
        ) : (
          <>
            <Metric
              label='Rating'
              value={rating?.toLocaleString('en-US') ?? '—'}
              detail={formatPeak(modeStats?.best)}
              icon={ChartNoAxesColumn}
              color='text-secondary'
            />
            <Metric
              label='Win Streak'
              value={
                loadingStreak ? null : (winStreak?.current.toString() ?? '—')
              }
              detail={loadingStreak ? undefined : formatStreakStart(winStreak)}
              icon={Flame}
              filled={!!winStreak && winStreak.current >= 3}
              color='text-accent'
            />
          </>
        )}
        <Metric
          label='Games'
          value={
            loadingPerformance
              ? null
              : (performance?.totalGames.toLocaleString('en-US') ?? '—')
          }
          detail={
            performance
              ? formatGamesPerDay(
                  performance.totalGames,
                  selectedPeriod,
                  timestamp,
                  profile.joined
                )
              : undefined
          }
          icon={Swords}
          color='text-foreground'
        />
        <Metric
          label='Win Rate'
          value={
            loadingPerformance
              ? null
              : performance?.winPercentage == null
                ? '—'
                : `${performance.winPercentage.toFixed(1)}%`
          }
          detail={
            performance
              ? `${performance.wins.toLocaleString('en-US')} ${performance.wins === 1 ? 'Win' : 'Wins'}`
              : undefined
          }
          icon={Percent}
          color='text-info'
        />
      </section>
      <p className='text-xs text-muted-foreground sm:text-sm'>
        {selectedMode === 'all'
          ? 'Peak rating reflects your all-time best. Top format reflects your highest current rating. Both are independent of the date filter.'
          : FORMAT_NOTE}
      </p>
      {selectedMode === 'all' && (
        <Card
          role='region'
          aria-label='Rating History'
          className='gap-3 rounded-2xl bg-panel p-3 sm:gap-5 sm:p-6'
        >
          <h2 className='text-lg font-semibold tracking-tight'>
            Rating History
          </h2>
          <div className='relative flex h-48 flex-col items-center justify-center gap-4 text-center sm:h-60'>
            <div
              aria-hidden='true'
              className='absolute inset-0 flex flex-col justify-between py-3'
            >
              {Array.from({ length: 5 }, (_, i) => (
                <span key={i} className='border-t' />
              ))}
            </div>
            <div className='relative flex flex-col items-center gap-3 bg-panel px-3 py-2'>
              <ChartArea aria-hidden='true' className='size-8 text-secondary' />
              <p className='text-sm font-medium text-balance sm:text-base'>
                Choose a format to see your rating journey.
              </p>
              <div className='flex flex-wrap justify-center gap-2'>
                {GAME_MODES.map(mode => {
                  const Icon = modeIcons[mode];
                  return (
                    <Button
                      key={mode}
                      type='button'
                      variant='outline'
                      size='sm'
                      className='rounded-lg hover:bg-primary/15 hover:text-primary'
                      onClick={() => navigate(mode, selectedPeriod)}
                    >
                      <Icon className='max-[380px]:hidden' />
                      {gameModeLabel(mode)}
                    </Button>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>
      )}
      {selectedMode !== 'all' &&
        (recentPerformance && !loadingOlder ? (
          <RatingChart
            profile={profile}
            recent={recentPerformance}
            currentRating={rating}
            mode={selectedMode}
            period={selectedPeriod}
          />
        ) : (
          <RatingPlaceholder retry={historyError ? retry : undefined} />
        ))}
      {(performance || loadingPerformance) && (
        <PerformanceBreakdown summary={performance} />
      )}
      {selectedMode === 'all' &&
        !performanceReady &&
        (historyError ? (
          <Alert>
            <AlertDescription className='justify-items-center gap-2 text-foreground'>
              Recent game history is unavailable.
              <Button type='button' size='sm' variant='outline' onClick={retry}>
                Try Again
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <p role='status' className='sr-only'>
            Loading recent games…
          </p>
        ))}
    </div>
  );
}
