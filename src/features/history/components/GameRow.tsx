import GameScorecard from '@/components/GameScorecard';
import {
  formatTimeControl,
  outcomeColors,
  sideColors
} from '@/components/gamePresentation';
import { opponentColor } from '@/domain/games';
import { gameModeLabel } from '@/domain/modes';
import type { HistoryGame } from '@/types/domain';
import { ChessPawn, ChevronDown } from 'lucide-react';
import { modeIcons } from '@/components/ModeSelector';
import { Skeleton } from '@/components/ui/skeleton';

const paceColors = {
  chess_rapid: 'text-secondary',
  chess_blitz: 'text-accent',
  chess_bullet: 'text-info'
};
const ratingTones = {
  win: 'border-[#65ee98]/25 bg-[#65ee98]/15',
  draw: 'border-[#cdcfde]/20 bg-[#cdcfde]/12',
  loss: 'border-[#ff8587]/25 bg-[#ff8587]/15'
};

const rowLayout =
  'grid min-h-15.25 w-full grid-cols-[minmax(0,1fr)_48px_36px_46px_16px] items-center gap-1.5 px-3 py-2.5 text-left text-[13px] min-[400px]:grid-cols-[minmax(0,1fr)_54px_42px_50px_16px] min-[400px]:gap-2 min-[541px]:grid-cols-[minmax(0,1.5fr)_1fr_1fr_56px_16px] lg:grid-cols-[minmax(0,1.7fr)_1fr_1fr_60px_16px] lg:gap-3 lg:px-4';

export function GameRowsSkeleton() {
  return (
    <div aria-hidden='true'>
      <div className='bg-background flex h-8.5 items-center justify-between border-y border-white/5 px-3 lg:px-4'>
        <Skeleton className='h-3 w-20' />
        <Skeleton className='h-3 w-24' />
      </div>
      <div className='divide-y'>
        {['w-3/4', 'w-1/2', 'w-2/3', 'w-4/5', 'w-3/5', 'w-1/2'].map(
          (width, i) => (
            <div
              key={i}
              className={rowLayout}
            >
              <div className='flex items-center gap-2 lg:gap-2.5'>
                <Skeleton className='hidden size-8.5 rounded-[10px] min-[541px]:block' />
                <div className='flex-1 space-y-2'>
                  <Skeleton className={'h-3.5 ' + width} />
                  <Skeleton className='h-2.5 w-2/3 max-w-20' />
                </div>
              </div>
              <div className='space-y-2'>
                <Skeleton className='h-3 w-10 min-[541px]:w-16' />
                <Skeleton className='h-2.5 w-7' />
              </div>
              <Skeleton className='h-3 w-8' />
              <Skeleton className='h-6 w-11 justify-self-end' />
              <Skeleton className='size-3' />
            </div>
          )
        )}
      </div>
    </div>
  );
}

export default function GameRow({
  game,
  expanded,
  toggle
}: {
  game: HistoryGame;
  expanded: boolean;
  toggle: () => void;
}) {
  const player = game[game.color];
  const opponent = game[opponentColor(game)];
  const playedAs =
    game.color === 'white' ? 'Played as White' : 'Played as Black';
  const Icon = modeIcons[game.mode];
  const secondary = 'mt-px text-xs font-normal text-[#c0c0ce]';
  const ratingBadge = `inline-flex min-w-11 items-center justify-center rounded-md border px-1.5 py-0.5 text-xs font-semibold tracking-tight whitespace-nowrap text-foreground min-[541px]:min-w-12.5 min-[541px]:px-2 min-[541px]:text-[13px] ${ratingTones[game.outcome]}`;

  return (
    <div
      className={
        expanded ? 'bg-[#232531] inset-shadow-[3px_0_var(--secondary)]' : ''
      }
    >
      <button
        aria-expanded={expanded}
        onClick={toggle}
        className={
          rowLayout + ' aria-expanded:bg-secondary/11 hover:bg-white/5'
        }
      >
        <span className='flex items-center gap-2 lg:gap-2.5'>
          <span
            aria-hidden
            className={`hidden size-8.5 shrink-0 place-items-center rounded-[10px] min-[541px]:grid ${sideColors[game.color]}`}
          >
            <ChessPawn size={21} />
          </span>
          <span className='font-semibold wrap-anywhere min-[541px]:text-sm'>
            {opponent.username}
            {opponent.rating !== undefined && (
              <span className={`whitespace-nowrap ${secondary}`}>
                {' '}
                ({opponent.rating})
              </span>
            )}
            <span
              className={`block ${secondary}`}
              title={playedAs}
            >
              {playedAs}
            </span>
          </span>
        </span>
        <span className='flex items-center gap-1.5 font-medium'>
          <Icon
            className={`hidden size-4 shrink-0 min-[541px]:block ${paceColors[game.mode]}`}
          />
          <span>
            {gameModeLabel(game.mode)}
            <span className={`block ${secondary}`}>
              {formatTimeControl(game.timeControl)}
            </span>
          </span>
        </span>
        <span
          className={`font-semibold min-[541px]:text-sm ${outcomeColors[game.outcome]}`}
        >
          <span className='capitalize'>{game.outcome}</span>
          <span className={`hidden min-[541px]:block ${secondary}`}>
            {game.finish}
          </span>
        </span>
        <span className='justify-self-end'>
          {player.rating !== undefined && (
            <span className={ratingBadge}>{player.rating}</span>
          )}
        </span>
        <ChevronDown
          size={16}
          className={expanded ? 'text-secondary rotate-180' : 'text-[#c0c0ce]'}
        />
      </button>
      {expanded && <GameScorecard game={game} />}
    </div>
  );
}
