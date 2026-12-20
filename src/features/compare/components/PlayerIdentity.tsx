import { Skeleton } from '@/components/ui/skeleton';
import { gameModeLabel } from '@/domain/modes';
import type { GameMode } from '@/types/domain';
import { ChessKnight, ChessRook, ChevronDown } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import type { ComparePlayer } from '../hooks/useCompareProfile';
import type { Side } from '../hooks/usePlayerSelection';

function Portrait({ avatar, right }: { avatar?: string; right: boolean }) {
  const [failed, setFailed] = useState(false);
  const Piece = right ? ChessKnight : ChessRook;

  return (
    <span
      aria-hidden
      className={
        'ring-offset-panel grid size-12 shrink-0 place-items-center overflow-hidden rounded-full ring-2 ring-offset-3 sm:size-15 lg:size-17 ' +
        (right
          ? 'bg-info ring-info/45 text-[#14333e]'
          : 'bg-primary ring-primary/45 text-[#411932]')
      }
    >
      {avatar && !failed ? (
        <Image
          src={avatar}
          alt=''
          width={68}
          height={68}
          unoptimized
          onError={() => setFailed(true)}
          className='size-full object-cover'
        />
      ) : (
        <Piece className='size-7 sm:size-9' />
      )}
    </span>
  );
}

export default function PlayerIdentity({
  player,
  side,
  mode,
  editing,
  onEdit
}: {
  player: ComparePlayer;
  side: Side;
  mode: GameMode;
  editing: boolean;
  onEdit: () => void;
}) {
  const right = side === 'opponent';

  if (!player.name)
    return (
      <div className='text-center text-[13px] text-[#cdcfde]'>
        Choose an Opponent Next
      </div>
    );

  return (
    <div
      className={
        'flex min-w-0 items-center gap-3 sm:gap-4 ' +
        (editing ? '' : 'flex-col text-center ') +
        (right
          ? 'sm:flex-row-reverse sm:text-right'
          : 'sm:flex-row sm:text-left')
      }
    >
      {player.loading ? (
        <Skeleton className='size-12 shrink-0 rounded-full sm:size-15 lg:size-17' />
      ) : (
        <Portrait
          avatar={player.avatar}
          right={right}
        />
      )}
      <div className='min-w-0'>
        <button
          id={'change-' + side}
          aria-label={
            'Change ' + (right ? 'Second' : 'First') + ' Player, ' + player.name
          }
          onClick={onEdit}
          className='inline-flex min-h-8 max-w-full items-center gap-1 rounded-lg text-sm font-bold tracking-tight hover:bg-white/5 min-[360px]:text-[15px] sm:text-lg lg:text-[22px]'
        >
          <span className='wrap-anywhere'>{player.name}</span>
          <ChevronDown className='size-4 shrink-0' />
        </button>
        <div
          className={
            'flex flex-wrap items-center gap-x-1.5 text-xs text-[#cdcfde] ' +
            (editing ? '' : 'justify-center ') +
            (right ? 'sm:justify-end' : 'sm:justify-start')
          }
        >
          {player.loading ? (
            <span
              role='status'
              className='flex h-6 items-center sm:h-7'
            >
              <span className='sr-only'>
                Loading profile for {player.name}…
              </span>
              <Skeleton className='h-4 w-12 sm:w-20' />
            </span>
          ) : player.error ? (
            <span role='alert'>
              Profile unavailable.{' '}
              <button
                onClick={player.retry}
                className='text-primary font-semibold'
              >
                Retry
              </button>
            </span>
          ) : (
            <>
              <strong
                className={
                  'text-base sm:text-lg ' +
                  (right ? 'text-info' : 'text-primary')
                }
              >
                {player.rating ?? 'Unrated'}
              </strong>
              <span className='hidden sm:inline'>{gameModeLabel(mode)}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
