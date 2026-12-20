import dynamic from 'next/dynamic';
import { ChartArea } from 'lucide-react';
import { modeIcons } from '@/components/ModeSelector';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { GAME_MODES, gameModeLabel } from '@/domain/modes';
import type useRecentPerformance from '@/features/overview/hooks/useRecentPerformance';
import type { GameMode, PlayerData, TimePeriod } from '@/types/domain';
import { ChartSkeleton } from './ProfileSkeleton';

function RatingPlaceholder({ retry }: { retry?: () => void }) {
  return (
    <Card
      role='region'
      aria-label='Rating History'
      className='bg-panel gap-3 rounded-2xl p-3 sm:gap-5 sm:p-6'
    >
      <div className='h-12'>
        <h2 className='text-lg font-semibold tracking-tight'>Rating History</h2>
        {!retry && <Skeleton className='mt-1 h-3 w-40' />}
      </div>
      {retry ? (
        <div className='flex h-48 items-center justify-center gap-2 text-sm sm:h-60'>
          <span role='alert'>Rating History Is Unavailable.</span>
          <Button
            size='sm'
            variant='outline'
            onClick={retry}
          >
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

interface RatingHistoryProps {
  player: PlayerData;
  mode: GameMode | 'all';
  period: TimePeriod;
  performance: ReturnType<typeof useRecentPerformance>;
  onSelectMode: (mode: GameMode) => void;
}

export default function RatingHistory({
  player,
  mode,
  period,
  performance: { data, loadingOlder, error, retry },
  onSelectMode
}: RatingHistoryProps) {
  if (mode === 'all')
    return (
      <Card
        role='region'
        aria-label='Rating History'
        className='bg-panel gap-3 rounded-2xl p-3 sm:gap-5 sm:p-6'
      >
        <h2 className='text-lg font-semibold tracking-tight'>Rating History</h2>
        <div className='relative flex h-48 flex-col items-center justify-center gap-4 text-center sm:h-60'>
          <div
            aria-hidden='true'
            className='absolute inset-0 flex flex-col justify-between py-3'
          >
            {Array.from({ length: 5 }, (_, i) => (
              <span
                key={i}
                className='border-t'
              />
            ))}
          </div>
          <div className='bg-panel relative flex flex-col items-center gap-3 px-3 py-2'>
            <ChartArea
              aria-hidden='true'
              className='text-secondary size-8'
            />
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
                    className='hover:bg-primary/15 hover:text-primary rounded-lg'
                    onClick={() => onSelectMode(mode)}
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
    );

  if (!data || loadingOlder) {
    return <RatingPlaceholder retry={error ? retry : undefined} />;
  }

  return (
    <RatingChart
      profile={player.profile}
      recent={data}
      currentRating={player.stats[mode]?.last.rating}
      mode={mode}
      period={period}
    />
  );
}
