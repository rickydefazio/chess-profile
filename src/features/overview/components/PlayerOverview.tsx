import { CalendarDays, ChevronDown } from 'lucide-react';
import ModeSelector from '@/components/ModeSelector';
import { OVERVIEW_PERIODS } from '@/features/overview/filters';
import useOverviewFilters from '@/features/overview/hooks/useOverviewFilters';
import type { PlayerData } from '@/types/domain';
import GameMetrics from './GameMetrics';
import ProfileHeader from './ProfileHeader';
import ProfileSkeleton from './ProfileSkeleton';
import PuzzleMetrics from './PuzzleMetrics';
import RatingHistory from './RatingHistory';

export default function PlayerOverview({
  username,
  player
}: {
  username: string;
  player?: PlayerData;
}) {
  const {
    selectedMode,
    selectedPeriod,
    selectMode,
    selectPeriod,
    shareUrl,
    performance
  } = useOverviewFilters(username, player);

  if (!player) return <ProfileSkeleton />;

  return (
    <div className='space-y-3 sm:space-y-5'>
      <ProfileHeader
        profile={player.profile}
        shareUrl={shareUrl}
      />
      <div className='flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'>
        <ModeSelector
          aria-label='Game Format'
          includePuzzles
          value={selectedMode}
          onValueChange={selectMode}
        />
        {selectedMode !== 'puzzles' && (
          <label className='relative flex items-center'>
            <CalendarDays className='text-secondary pointer-events-none absolute left-3 size-4' />
            <select
              aria-label='Time Period'
              className='bg-panel hover:border-secondary/50 focus-visible:outline-ring h-11 w-full cursor-pointer appearance-none rounded-xl border pr-9 pl-10 text-sm font-medium focus-visible:outline-2'
              value={selectedPeriod}
              onChange={event => selectPeriod(event.target.value)}
            >
              {OVERVIEW_PERIODS.map(([key, label]) => (
                <option
                  key={key}
                  value={key}
                >
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown className='pointer-events-none absolute right-3 size-4' />
          </label>
        )}
      </div>
      {selectedMode === 'puzzles' ? (
        <PuzzleMetrics stats={player.stats} />
      ) : (
        <GameMetrics
          player={player}
          mode={selectedMode}
          period={selectedPeriod}
          performance={performance}
        >
          <RatingHistory
            player={player}
            mode={selectedMode}
            period={selectedPeriod}
            performance={performance}
            onSelectMode={selectMode}
          />
        </GameMetrics>
      )}
    </div>
  );
}
