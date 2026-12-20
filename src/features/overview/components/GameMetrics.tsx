import type { ReactNode } from 'react';
import {
  ChartNoAxesColumn,
  Flame,
  Percent,
  Swords,
  Trophy
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { modeIcons } from '@/components/ModeSelector';
import { gameModeLabel } from '@/domain/modes';
import { DAY } from '@/domain/ratings';
import {
  calculatePerformance,
  getHighestPeakRating
} from '@/domain/statistics';
import { FORMAT_NOTE } from '@/features/overview/filters';
import type useRecentPerformance from '@/features/overview/hooks/useRecentPerformance';
import type {
  PlayerData,
  GameModeStats,
  GameMode,
  WinStreak,
  RecordsByMode,
  TimePeriod
} from '@/types/domain';
import Metric from './Metric';
import PerformanceBreakdown from './PerformanceBreakdown';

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

interface GameMetricsProps {
  player: PlayerData;
  mode: GameMode | 'all';
  period: TimePeriod;
  performance: ReturnType<typeof useRecentPerformance>;
  children: ReactNode;
}

export default function GameMetrics({
  player: { profile, stats, timestamp },
  mode: selectedMode,
  period: selectedPeriod,
  performance: { data: recentPerformance, error: historyError, retry },
  children
}: GameMetricsProps) {
  const bestRating = stats.calculatedStats?.bestRating;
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
    <>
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
      <p className='text-muted-foreground text-xs sm:text-sm'>
        {selectedMode === 'all'
          ? 'Peak rating reflects your all-time best. Top format reflects your highest current rating. Both are independent of the date filter.'
          : FORMAT_NOTE}
      </p>
      {children}
      {(performance || loadingPerformance) && (
        <PerformanceBreakdown summary={performance} />
      )}
      {selectedMode === 'all' &&
        !performanceReady &&
        (historyError ? (
          <Alert>
            <AlertDescription className='text-foreground justify-items-center gap-2'>
              Recent game history is unavailable.
              <Button
                type='button'
                size='sm'
                variant='outline'
                onClick={retry}
              >
                Try Again
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <p
            role='status'
            className='sr-only'
          >
            Loading recent games…
          </p>
        ))}
    </>
  );
}
