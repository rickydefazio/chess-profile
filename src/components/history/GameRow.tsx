import {
  ArrowUpRight,
  ArrowLeftRight,
  BookOpen,
  ChessPawn,
  ChevronDown,
  MoveRight
} from 'lucide-react';
import Link from 'next/link';
import { compareUrl } from '@/utils/compare';
import type { HistoryGame } from '@/types';
import formatGameTypes from '@/utils/formatGameTypes';
import { opponentColor } from '@/utils/history';
import { modeIcons } from '../ModeSelector';
import { Skeleton } from '../ui/skeleton';
import { colors } from './Activity';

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
const sideColors = {
  white: 'bg-foreground text-[#474b5d]',
  black: 'border bg-navigation text-[#abadc1]'
};
export function timeControl(value?: string) {
  if (!value) return;
  if (!/^\d+(\+\d+)?$/.test(value)) return value;
  const [seconds, increment] = value.split('+').map(Number);
  const base = seconds % 60 ? seconds + ' sec' : seconds / 60;
  return increment
    ? base + ' | ' + increment
    : seconds % 60
      ? base
      : base + ' min';
}

function Player({
  game,
  side
}: {
  game: HistoryGame;
  side: 'white' | 'black';
}) {
  const player = game[side];
  return (
    <div className='flex min-w-0 items-center gap-2.5 last:flex-row-reverse last:text-right'>
      <span
        aria-hidden
        className={`hidden size-10 shrink-0 rounded-xl @min-[471px]:block ${sideColors[side]}`}
      />
      <div className='wrap-anywhere'>
        <div className='text-[13px] font-semibold tracking-tight @min-[471px]:text-[15px]'>
          {player.username}
        </div>
        <div className='mt-0.5 text-xs text-[#c0c0ce] capitalize @min-[471px]:text-[13px]'>
          {side}
          {player.rating && ' · ' + player.rating}
        </div>
      </div>
    </div>
  );
}

export function Scorecard({
  game,
  showCompare = true
}: {
  game: HistoryGame;
  showCompare?: boolean;
}) {
  const player = game[game.color].username;
  const opponent = game[opponentColor(game)].username;
  const action =
    'group flex min-h-11 min-w-0 items-center justify-center gap-1 px-1.5 py-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring @min-[541px]:gap-1.5 @min-[541px]:px-3.5 @min-[541px]:text-[13px]';
  const whiteWon = (game.color === 'white') === (game.outcome === 'win');
  const [white, black] =
    game.outcome === 'draw' ? ['½', '½'] : whiteWon ? ['1', '0'] : ['0', '1'];
  return (
    <div role='group' aria-label='Game Details' className='@container'>
      <div className='px-3.5 lg:px-5'>
        <div className='grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 py-4 @min-[471px]:gap-3 @min-[471px]:py-4.5'>
          <Player game={game} side='white' />
          <div className='text-lg font-semibold @min-[471px]:text-[23px]'>
            {white}
            <span className='px-1 font-normal text-[#989bad] @min-[471px]:px-2'>
              –
            </span>
            {black}
          </div>
          <Player game={game} side='black' />
        </div>
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-t py-3 text-xs text-[#c0c0ce] empty:hidden @min-[471px]:text-[13px] ${!game.opening && !game.moves ? 'min-[541px]:hidden' : ''}`}
        >
          {game.opening && (
            <div className='flex min-w-0 items-center gap-2'>
              <BookOpen className='size-4 shrink-0 text-secondary' />
              Opening{' '}
              <strong className='font-medium wrap-anywhere text-foreground'>
                {game.opening}
              </strong>
            </div>
          )}
          {(game.finish || game.moves) && (
            <div
              className={`flex items-center gap-1.5 ${game.moves ? '' : 'min-[541px]:hidden'}`}
            >
              {game.finish && (
                <span className='min-[541px]:hidden'>{game.finish}</span>
              )}
              {game.moves && (
                <>
                  <MoveRight className='size-4 text-secondary' />
                  {game.moves} {game.moves === 1 ? 'move' : 'moves'}
                </>
              )}
            </div>
          )}
        </div>
      </div>
      {(game.url || showCompare) && (
        <div className='grid auto-cols-fr grid-flow-col divide-x border-t'>
          {game.url && (
            <a
              href={game.url}
              target='_blank'
              rel='noopener noreferrer'
              aria-label='Review Game on Chess.com'
              className={`${action} bg-primary/6 text-primary hover:bg-primary/13`}
            >
              <span className='hidden @min-[541px]:inline'>
                Review Game on Chess.com
              </span>
              <span className='@min-[541px]:hidden'>Review game ↗</span>
              <ArrowUpRight
                aria-hidden
                className='hidden size-4 shrink-0 transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 @min-[541px]:block'
              />
            </a>
          )}
          {showCompare && (
            <Link
              href={compareUrl(player, opponent, game.mode)}
              aria-label={`Compare ${player} with ${opponent}`}
              className={`${action} bg-secondary/7 text-[#c8a4ff] hover:bg-secondary/15`}
            >
              <ArrowLeftRight aria-hidden className='size-4 shrink-0' />
              <span className='hidden wrap-anywhere @min-[541px]:inline'>
                Compare with {opponent}
              </span>
              <span className='@min-[541px]:hidden'>Compare players</span>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

const rowLayout =
  'grid min-h-15.25 w-full grid-cols-[minmax(0,1fr)_48px_36px_46px_16px] items-center gap-1.5 px-3 py-2.5 text-left text-[13px] min-[400px]:grid-cols-[minmax(0,1fr)_54px_42px_50px_16px] min-[400px]:gap-2 min-[541px]:grid-cols-[minmax(0,1.5fr)_1fr_1fr_56px_16px] lg:grid-cols-[minmax(0,1.7fr)_1fr_1fr_60px_16px] lg:gap-3 lg:px-4';

export function GameRowsSkeleton() {
  return (
    <div aria-hidden='true'>
      <div className='flex h-8.5 items-center justify-between border-y border-white/5 bg-background px-3 lg:px-4'>
        <Skeleton className='h-3 w-20' />
        <Skeleton className='h-3 w-24' />
      </div>
      <div className='divide-y'>
        {['w-3/4', 'w-1/2', 'w-2/3', 'w-4/5', 'w-3/5', 'w-1/2'].map(
          (width, i) => (
            <div key={i} className={rowLayout}>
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
          rowLayout + ' hover:bg-white/5 aria-expanded:bg-secondary/11'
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
              title={`${player.username} played as ${game.color}`}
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
            {formatGameTypes(game.mode)}
            <span className={`block ${secondary}`}>
              {timeControl(game.timeControl)}
            </span>
          </span>
        </span>
        <span
          className={`font-semibold min-[541px]:text-sm ${colors[game.outcome]}`}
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
          className={expanded ? 'rotate-180 text-secondary' : 'text-[#c0c0ce]'}
        />
      </button>
      {expanded && <Scorecard game={game} />}
    </div>
  );
}
