import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import ProfileHeader from './ProfileHeader';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import useRecentPerformance from '@/hooks/useRecentPerformance';
import type {
  GameType,
  Profile,
  RecordStats,
  Stats,
  StatsWithCalculated,
  TimePeriod,
  WinStreaks
} from '@/types';
import { calculatePerformance } from '@/utils/calculateStats';
import formatGameTypes from '@/utils/formatGameTypes';
import { GAME_TYPES } from '@/utils/isGameType';
import { useState } from 'react';
import Performance from './Performance';
import Metric from './Metric';
import {
  CalendarDays,
  ChartNoAxesColumn,
  ChevronDown,
  Clock,
  Flame,
  Gauge,
  LayoutGrid,
  Percent,
  Swords,
  Zap
} from 'lucide-react';
import StatTable from './StatTable';
import WinStreak from './WinStreak';

const GAME_MODES = ['all', ...GAME_TYPES] as const;
const modeIcons = {
  all: LayoutGrid,
  chess_rapid: Clock,
  chess_blitz: Zap,
  chess_bullet: Gauge
};
const periods = [
  ['all', 'All time'],
  ['7', 'Last 7 days'],
  ['30', 'Last 30 days'],
  ['90', 'Last 90 days'],
  ['365', 'Last year']
] as const;
type SelectedMode = 'all' | GameType;

interface ProfileCardProps {
  profile: Profile;
  stats: StatsWithCalculated;
  winStreaks: WinStreaks | null;
}

export default function ProfileCard({
  profile,
  stats,
  winStreaks
}: ProfileCardProps) {
  const [selectedMode, setSelectedMode] = useState<SelectedMode>('all');
  const [selectedPeriod, setSelectedPeriod] = useState<TimePeriod>('all');
  const {
    data: recentPerformance,
    error: historyError,
    retry
  } = useRecentPerformance(profile.username);
  const filteredStats: Stats =
    selectedMode === 'all' ? stats : { [selectedMode]: stats[selectedMode] };
  const periodStats: RecordStats =
    selectedPeriod === 'all'
      ? stats
      : (recentPerformance?.periods[selectedPeriod] ?? {});
  const filteredRecords: RecordStats =
    selectedMode === 'all'
      ? periodStats
      : { [selectedMode]: periodStats[selectedMode] };
  const performanceReady = selectedPeriod === 'all' || !!recentPerformance;
  const performance = performanceReady
    ? calculatePerformance(filteredRecords)
    : null;
  const rating =
    selectedMode === 'all' ? null : stats[selectedMode]?.last.rating;
  const winStreak = selectedMode === 'all' ? null : winStreaks?.[selectedMode];

  return (
    <div className='space-y-3 sm:space-y-5'>
      <ProfileHeader profile={profile} />
      <div className='flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'>
        <ToggleGroup
          type='single'
          aria-label='Game mode'
          spacing={1}
          className='w-full rounded-xl border bg-navigation/25 p-1 sm:w-auto'
          value={selectedMode}
          onValueChange={value => {
            const mode = GAME_MODES.find(mode => mode === value);
            if (mode) setSelectedMode(mode);
          }}
        >
          {GAME_MODES.map(mode => {
            const Icon = modeIcons[mode];
            return (
              <ToggleGroupItem
                key={mode}
                value={mode}
                className='h-10 flex-1 gap-1 rounded-lg px-1 text-foreground/80 data-[state=on]:bg-primary/15 data-[state=on]:text-primary sm:flex-none sm:gap-2 sm:px-3'
              >
                <Icon className='size-4 max-[380px]:hidden' />
                {mode === 'all' ? 'All' : formatGameTypes(mode)}
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
        <label className='relative flex items-center'>
          <CalendarDays className='pointer-events-none absolute left-3 size-4 text-secondary' />
          <select
            aria-label='Time period'
            className='h-11 w-full cursor-pointer appearance-none rounded-xl border bg-panel pr-9 pl-10 text-sm font-medium hover:border-secondary/50 focus-visible:outline-2 focus-visible:outline-ring'
            value={selectedPeriod}
            onChange={event => {
              const period = periods.find(
                ([key]) => key === event.target.value
              );
              if (period) setSelectedPeriod(period[0]);
            }}
          >
            {periods.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <ChevronDown className='pointer-events-none absolute right-3 size-4' />
        </label>
      </div>
      <section
        aria-label='Player statistics'
        className={`grid grid-cols-2 gap-2 sm:gap-4 ${selectedMode !== 'all' ? 'md:grid-cols-4' : ''}`}
      >
        {selectedMode !== 'all' && (
          <>
            <Metric
              label='Rating'
              value={rating?.toLocaleString('en-US') ?? '—'}
              icon={ChartNoAxesColumn}
              color='text-secondary'
            >
              <p>
                Current {formatGameTypes(selectedMode)} rating, independent of
                the selected period.
              </p>
              <StatTable metric='rating' data={filteredStats} />
            </Metric>
            <Metric
              label='Win streak'
              value={winStreak?.current.toString() ?? '—'}
              icon={Flame}
              filled={!!winStreak && winStreak.current >= 3}
              color='text-accent'
            >
              {winStreak ? (
                <WinStreak data={{ ...winStreak, mode: selectedMode }} />
              ) : (
                <p>Win streak data is unavailable.</p>
              )}
            </Metric>
          </>
        )}
        <Metric
          label='Games'
          value={performance?.totalGames.toLocaleString('en-US') ?? '—'}
          icon={Swords}
          color='text-foreground'
        />
        <Metric
          label='Win rate'
          value={
            performance?.winPercentage == null
              ? '—'
              : `${performance.winPercentage.toFixed(1)}%`
          }
          icon={Percent}
          color='text-info'
        />
      </section>
      <p className='text-xs text-muted-foreground sm:text-sm'>
        {selectedMode === 'all'
          ? 'Choose a game mode to see the current rating and win streak.'
          : 'The date filter only affects game results.'}
      </p>
      {performance ? (
        <Performance records={filteredRecords} summary={performance} />
      ) : historyError ? (
        <Alert>
          <AlertDescription className='justify-items-center gap-2 text-foreground'>
            Recent game history is unavailable.
            <Button type='button' size='sm' variant='outline' onClick={retry}>
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <p
          role='status'
          className='py-4 text-center text-sm motion-safe:animate-pulse'
        >
          Loading recent games…
        </p>
      )}
    </div>
  );
}
