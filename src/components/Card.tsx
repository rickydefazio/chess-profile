import useRecentPerformance from '@/hooks/useRecentPerformance';
import type {
  GameType,
  Profile,
  RecordStats,
  Stats,
  StatsWithCalculated,
  TimePeriod,
  WinStreakDetails,
  WinStreaks
} from '@/types';
import { calculatePerformance, getBestRating } from '@/utils/calculateStats';
import formatGameTypes from '@/utils/formatGameTypes';
import { GAME_TYPES } from '@/utils/isGameType';
import { DateTime } from 'luxon';
import Image from 'next/image';
import { useState } from 'react';
import defaultImage from '../../public/defaultImage.jpg';
import CopyProfileLinkButton from './CopyProfileLinkButton';

const GAME_MODES = ['all', ...GAME_TYPES] as const;
type SelectedMode = 'all' | GameType;

interface CardProps {
  profile: Profile;
  stats: StatsWithCalculated;
  winStreaks: WinStreaks | null;
  setModalContent: React.Dispatch<React.SetStateAction<any>>;
}

export default function Card({
  profile,
  stats,
  winStreaks,
  setModalContent
}: CardProps) {
  const [selectedMode, setSelectedMode] = useState<SelectedMode>('all');
  const [selectedPeriod, setSelectedPeriod] = useState<TimePeriod>('all');
  const {
    data: recentPerformance,
    error: historyError,
    retry
  } = useRecentPerformance(profile.username);
  const { name, username, location, avatar, url, last_online, title } = profile;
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
  const { wins, draws, losses, totalGames, winPercentage } =
    calculatePerformance(filteredRecords);
  const performanceReady = selectedPeriod === 'all' || !!recentPerformance;
  const bestRating = getBestRating(filteredStats);
  const winStreak = selectedMode === 'all' ? null : winStreaks?.[selectedMode];

  const getLastOnlineDisplay = () => {
    if (!last_online) return 'Never';
    return DateTime.fromSeconds(last_online)
      .setZone('local')
      .toFormat("MMMM d, yyyy 'at' h:mm a");
  };

  const handleModalOpen = (
    title: string,
    data: Stats | RecordStats | WinStreakDetails
  ) => {
    setModalContent({ title, data });
  };

  return (
    <div className='card w-96 bg-base-100 shadow-xl'>
      <div className='flex justify-center pt-4'>
        <div className='flex flex-col items-center'>
          <h2 className='card-title'>
            {name ?? username}
            {title && (
              <span className='text-secondary text-sm'>{`(${title})`}</span>
            )}
          </h2>
          <p className='text-primary'>{location ?? 'Location Unknown'}</p>
          <p className='text-sm text-yellow-50 text-opacity-60 whitespace-nowrap pt-[4px]'>
            📆 {getLastOnlineDisplay()}
          </p>
        </div>
      </div>
      <figure className='px-10 pt-10'>
        <Image
          unoptimized
          src={avatar ?? defaultImage}
          key={avatar}
          width={250}
          height={500}
          alt={`Profile picture of ${name ?? username}`}
          className='h-48 w-48 rounded-full object-cover'
          priority
        />
      </figure>
      <div className='card-body items-center text-center'>
        <div role='group' aria-label='Game mode' className='flex w-full gap-1'>
          {GAME_MODES.map(mode => (
            <button
              key={mode}
              type='button'
              aria-pressed={selectedMode === mode}
              onClick={() => setSelectedMode(mode)}
              className={`btn btn-sm flex-1 ${selectedMode === mode ? 'btn-primary' : 'btn-ghost'}`}
            >
              {mode === 'all' ? 'All' : formatGameTypes(mode)}
            </button>
          ))}
        </div>
        <div
          role='group'
          aria-label='Time period'
          className='flex w-full gap-1'
        >
          {(['7', '30', '90', '365', 'all'] as const).map(period => (
            <button
              key={period}
              type='button'
              aria-pressed={selectedPeriod === period}
              onClick={() => setSelectedPeriod(period)}
              className={`btn btn-sm flex-1 px-2 ${selectedPeriod === period ? 'btn-primary' : 'btn-ghost'}`}
            >
              {period === 'all'
                ? 'All'
                : period === '365'
                  ? '1Y'
                  : `${period}D`}
            </button>
          ))}
        </div>
        {selectedMode !== 'all' && (
          <div className='flex w-full flex-wrap justify-around gap-2'>
            <label
              htmlFor='my-modal-4'
              className={'cursor-pointer'}
              title='Current rating; unaffected by the time period'
              onClick={() => handleModalOpen('Ratings', filteredStats)}
            >
              <div className='badge-secondary badge-outline badge font-bold'>
                {bestRating
                  ? `Current ${formatGameTypes(bestRating.type)}: ${bestRating.rating}`
                  : 'No Rating'}
              </div>
            </label>
            {winStreak ? (
              <label
                htmlFor='my-modal-4'
                className='cursor-pointer'
                title={`Current ${formatGameTypes(selectedMode)} win streak`}
                onClick={() =>
                  handleModalOpen('Win Streak', { ...winStreak, mode: selectedMode })
                }
              >
                <div className='badge-info badge-outline badge font-bold'>
                  Win Streak: {winStreak.current}{' '}
                  {winStreak.current >= 3 && (
                    <span className='pl-1 text-xs'>🔥</span>
                  )}
                </div>
              </label>
            ) : (
              <span className='badge-info badge-outline badge font-bold'>
                Win Streak: Unavailable
              </span>
            )}
          </div>
        )}
        {performanceReady ? (
          <>
            <div className='stats shadow'>
              <div className='stat'>
                <label
                  htmlFor='my-modal-4'
                  className={'cursor-pointer'}
                  onClick={() => handleModalOpen('Wins', filteredRecords)}
                >
                  <div className='stat-title text-green-500'>Wins</div>
                  <div className='stat-value text-2xl'>{wins ?? 0}</div>
                </label>
              </div>
              <div className='stat'>
                <label
                  htmlFor='my-modal-4'
                  className={'cursor-pointer'}
                  onClick={() => handleModalOpen('Draws', filteredRecords)}
                >
                  <div className='stat-title'>Draws</div>
                  <div className='stat-value text-2xl'>{draws ?? 0}</div>
                </label>
              </div>
              <div className='stat'>
                <label
                  htmlFor='my-modal-4'
                  className={'cursor-pointer'}
                  onClick={() => handleModalOpen('Losses', filteredRecords)}
                >
                  <div className='stat-title text-red-500'>Losses</div>
                  <div className='stat-value text-2xl'>{losses ?? 0}</div>
                </label>
              </div>
            </div>
            <dl className='flex w-full justify-around py-2'>
              <div>
                <dt className='text-sm text-base-content/70'>Total games</dt>
                <dd className='text-xl font-bold'>
                  {totalGames.toLocaleString('en-US')}
                </dd>
              </div>
              <div>
                <dt
                  className='text-sm text-base-content/70'
                  title='Wins divided by total games, including draws'
                >
                  Win percentage
                </dt>
                <dd className='text-xl font-bold'>
                  {winPercentage === null
                    ? '—'
                    : `${winPercentage.toFixed(1)}%`}
                </dd>
              </div>
            </dl>
          </>
        ) : historyError ? (
          <div role='alert' className='py-4 text-sm'>
            <p>Recent game history is unavailable.</p>
            <button
              type='button'
              className='btn btn-sm btn-outline mt-2'
              onClick={retry}
            >
              Try again
            </button>
          </div>
        ) : (
          <p role='status' className='py-4 text-sm animate-pulse'>
            Loading recent games…
          </p>
        )}
        <div className='card-actions'>
          <CopyProfileLinkButton key={username} username={username} />
          <a
            href={url}
            target='_blank'
            rel='noopener noreferrer'
            className='btn-primary btn'
          >
            View Profile
          </a>
        </div>
      </div>
    </div>
  );
}
