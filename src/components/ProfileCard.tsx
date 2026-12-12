import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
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
import { getBestRating } from '@/utils/calculateStats';
import formatGameTypes from '@/utils/formatGameTypes';
import { GAME_TYPES } from '@/utils/isGameType';
import { useState } from 'react';
import Performance from './Performance';
import StatDialog from './StatDialog';
import StatTable from './StatTable';
import WinStreak from './WinStreak';

const GAME_MODES = ['all', ...GAME_TYPES] as const;
const TIME_PERIODS = ['7', '30', '90', '365', 'all'] as const;
const filterItemClassName =
  'flex-1 px-1 font-semibold uppercase data-[state=on]:bg-primary data-[state=on]:text-primary-foreground';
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
  const bestRating = getBestRating(filteredStats);
  const winStreak = selectedMode === 'all' ? null : winStreaks?.[selectedMode];

  return (
    <div className='space-y-5'>
      <ProfileHeader profile={profile} />
      <div className='mx-auto flex max-w-sm flex-col items-center gap-2'>
        <ToggleGroup
          type='single'
          aria-label='Game mode'
          size='sm'
          spacing={1}
          className='w-full'
          value={selectedMode}
          onValueChange={value => {
            const mode = GAME_MODES.find(mode => mode === value);
            if (mode) setSelectedMode(mode);
          }}
        >
          {GAME_MODES.map(mode => (
            <ToggleGroupItem
              key={mode}
              value={mode}
              className={filterItemClassName}
            >
              {mode === 'all' ? 'All' : formatGameTypes(mode)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <ToggleGroup
          type='single'
          aria-label='Time period'
          size='sm'
          spacing={1}
          className='w-full'
          value={selectedPeriod}
          onValueChange={value => {
            const period = TIME_PERIODS.find(period => period === value);
            if (period) setSelectedPeriod(period);
          }}
        >
          {TIME_PERIODS.map(period => (
            <ToggleGroupItem
              key={period}
              value={period}
              className={filterItemClassName}
            >
              {period === 'all'
                ? 'All'
                : period === '365'
                  ? '1Y'
                  : `${period}D`}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {selectedMode !== 'all' && (
          <div className='flex w-full flex-wrap justify-around gap-2'>
            <StatDialog
              title='Ratings'
              trigger={
                <Badge
                  asChild
                  variant='outline'
                  className='border-current text-sm font-bold text-secondary hover:bg-secondary/10'
                >
                  <button
                    type='button'
                    title='Current rating; unaffected by the time period'
                  >
                    {bestRating
                      ? `Current ${formatGameTypes(bestRating.type)}: ${bestRating.rating}`
                      : 'No Rating'}
                  </button>
                </Badge>
              }
            >
              <p className='text-accent'>
                Your <strong>current rating</strong> for the selected game mode.
                The time period does not affect this rating.
              </p>
              <StatTable metric='rating' data={filteredStats} />
            </StatDialog>
            {winStreak ? (
              <StatDialog
                title='Win Streak'
                trigger={
                  <Badge
                    asChild
                    variant='outline'
                    className='border-current text-sm font-bold text-info hover:bg-info/10'
                  >
                    <button
                      type='button'
                      title={`Current ${formatGameTypes(selectedMode)} win streak`}
                    >
                      Win Streak: {winStreak.current}
                      {winStreak.current >= 3 && (
                        <span className='text-xs'>🔥</span>
                      )}
                    </button>
                  </Badge>
                }
              >
                <WinStreak data={{ ...winStreak, mode: selectedMode }} />
              </StatDialog>
            ) : (
              <Badge
                variant='outline'
                className='border-current text-sm font-bold text-info'
              >
                Win Streak: Unavailable
              </Badge>
            )}
          </div>
        )}
        {performanceReady ? (
          <Performance records={filteredRecords} />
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
          <p role='status' className='py-4 text-sm motion-safe:animate-pulse'>
            Loading recent games…
          </p>
        )}
      </div>
    </div>
  );
}
