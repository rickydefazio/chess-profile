import { opponentColor } from '@/domain/games';
import { compareUrl } from '@/lib/compareUrl';
import type { HistoryGame } from '@/types/domain';
import {
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  MoveRight
} from 'lucide-react';
import Link from 'next/link';
import { moveCount, sideColors } from './gamePresentation';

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

export default function GameScorecard({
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
    <div
      role='group'
      aria-label='Game Details'
      className='@container'
    >
      <div className='px-3.5 lg:px-5'>
        <div className='grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 py-4 @min-[471px]:gap-3 @min-[471px]:py-4.5'>
          <Player
            game={game}
            side='white'
          />
          <div className='text-lg font-semibold @min-[471px]:text-[23px]'>
            {white}
            <span className='px-1 font-normal text-[#989bad] @min-[471px]:px-2'>
              –
            </span>
            {black}
          </div>
          <Player
            game={game}
            side='black'
          />
        </div>
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-t py-3 text-xs text-[#c0c0ce] empty:hidden @min-[471px]:text-[13px] ${!game.opening && !game.moves ? 'min-[541px]:hidden' : ''}`}
        >
          {game.opening && (
            <div className='flex min-w-0 items-center gap-2'>
              <BookOpen className='text-secondary size-4 shrink-0' />
              Opening{' '}
              <strong className='text-foreground font-medium wrap-anywhere'>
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
                  <MoveRight className='text-secondary size-4' />
                  {moveCount(game.moves)}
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
              <span className='@min-[541px]:hidden'>Review Game ↗</span>
              <ArrowUpRight
                aria-hidden
                className='hidden size-4 shrink-0 transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 @min-[541px]:block'
              />
            </a>
          )}
          {showCompare && (
            <Link
              href={compareUrl(player, opponent, game.mode)}
              aria-label={`Compare ${player} With ${opponent}`}
              className={`${action} bg-secondary/7 hover:bg-secondary/15 text-[#c8a4ff]`}
            >
              <ArrowLeftRight
                aria-hidden
                className='size-4 shrink-0'
              />
              <span className='hidden wrap-anywhere @min-[541px]:inline'>
                Compare With {opponent}
              </span>
              <span className='@min-[541px]:hidden'>Compare Players</span>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
