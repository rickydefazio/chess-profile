import GameScorecard from '@/components/GameScorecard';
import {
  formatTimeControl,
  moveCount,
  outcomeColors
} from '@/components/gamePresentation';
import { Skeleton } from '@/components/ui/skeleton';
import type { Archive } from '@/features/compare/hooks/useCompareArchive';
import type { HistoryGame } from '@/types/domain';
import { recentOpponents } from '@/features/compare/games';
import { gameModeLabel } from '@/domain/modes';
import { opponentColor } from '@/domain/games';
import { BookOpen, ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';

const date = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC'
});
const meetingDate = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeZone: 'UTC'
});
const heading = 'flex min-h-12 items-center justify-between gap-2 px-3 sm:px-5';
const row =
  'grid min-h-16 w-full items-center gap-2 border-t px-3 py-3 text-left text-[13px] enabled:hover:bg-white/5 sm:min-h-18 sm:gap-4 sm:px-5 sm:text-sm';
const opponentRow =
  row +
  ' grid-cols-[minmax(0,1.3fr)_minmax(max-content,1fr)_auto] sm:grid-cols-[minmax(0,1.6fr)_1fr_auto]';

export function ArchiveError({
  error,
  retry
}: {
  error: string;
  retry: () => void;
}) {
  return (
    <div
      role='status'
      className='py-4 text-center text-[13px] text-[#c0c0ce]'
    >
      {error}{' '}
      <button
        onClick={retry}
        className='text-primary p-2 font-semibold'
      >
        Retry
      </button>
    </div>
  );
}

export function Suggestions({
  archive,
  exclude,
  choose,
  busy
}: {
  archive: Archive;
  exclude: string;
  choose: (name: string) => void;
  busy: boolean;
}) {
  const { games, error } = archive;
  const opponents = games && recentOpponents(games, exclude);

  return (
    <section className='bg-panel overflow-hidden rounded-2xl border'>
      <div className={heading}>
        <h2>Recent Opponents</h2>
        <span className='text-xs text-[#c0c0ce]'>Last Game</span>
      </div>
      {error ? (
        <ArchiveError
          error={error}
          retry={archive.retry}
        />
      ) : !opponents ? (
        <div role='status'>
          <span className='sr-only'>Loading recent opponents…</span>
          {['w-2/3', 'w-1/2', 'w-3/4', 'w-3/5'].map(width => (
            <div
              key={width}
              className={opponentRow}
            >
              <Skeleton className={'h-3.5 max-w-40 ' + width} />
              <div className='space-y-2'>
                <Skeleton className='h-3 w-10' />
                <Skeleton className='h-2.5 w-20 sm:w-28' />
              </div>
              <Skeleton className='h-3.5 w-14 sm:w-20' />
            </div>
          ))}
        </div>
      ) : !opponents.length ? (
        <p className='border-t p-4 text-center text-[#c0c0ce]'>
          No recent opponents in the last 90 days.
        </p>
      ) : (
        opponents.map(game => {
          const player = game[opponentColor(game)];

          return (
            <button
              key={game.id}
              className={opponentRow}
              onClick={() => choose(player.username)}
              disabled={busy}
            >
              <span className='font-semibold wrap-anywhere'>
                {player.username}
              </span>
              <span>
                <span
                  className={
                    'font-semibold capitalize ' + outcomeColors[game.outcome]
                  }
                >
                  {game.outcome}
                </span>
                <span className='block text-[11px] text-[#c0c0ce] sm:text-xs'>
                  {date.format(game.timestamp * 1000)} ·{' '}
                  {gameModeLabel(game.mode)}
                </span>
              </span>
              <span className='text-primary flex items-center gap-1 font-semibold'>
                {exclude ? 'Select' : 'Compare'}
                <ChevronRight className='hidden size-4 sm:block' />
              </span>
            </button>
          );
        })
      )}
    </section>
  );
}

export function Meetings({ games }: { games: HistoryGame[] }) {
  const [more, setMore] = useState(false);
  const [expanded, setExpanded] = useState<string>();

  return (
    <section className='bg-panel overflow-hidden rounded-2xl border'>
      <div className={heading}>
        <h2>Recent Meetings</h2>
        {games.length > 3 ? (
          <button
            className='text-secondary min-h-11 text-[13px] font-semibold'
            aria-expanded={more}
            onClick={() => {
              setMore(!more);
              setExpanded(undefined);
            }}
          >
            {more ? 'Show Fewer' : 'View All ' + games.length}
          </button>
        ) : (
          <span className='text-xs text-[#c0c0ce]'>Rated Games</span>
        )}
      </div>
      {(more ? games : games.slice(0, 3)).map(game => {
        const open = expanded === game.id;
        const win = game.outcome === 'win';
        const winner = game[win ? game.color : opponentColor(game)].username;
        const draw = game.outcome === 'draw';

        return (
          <div
            key={game.id}
            className={open ? 'bg-[#232531]' : ''}
          >
            <button
              aria-expanded={open}
              onClick={() => setExpanded(open ? undefined : game.id)}
              className={
                row +
                ' aria-expanded:bg-secondary/11 grid-cols-[1fr_1.1fr_16px] min-[360px]:grid-cols-[1.2fr_1fr_16px] min-[541px]:grid-cols-[1.6fr_1.1fr_1fr_auto_16px]'
              }
            >
              <span className='flex min-w-0 items-center gap-3'>
                <span className='bg-secondary/10 text-secondary hidden size-10 shrink-0 place-items-center rounded-lg sm:grid'>
                  <BookOpen size={21} />
                </span>
                <span className='wrap-anywhere'>
                  <strong className='font-semibold'>
                    {game.opening || 'Standard Chess'}
                  </strong>
                  <span className='block text-xs text-[#c0c0ce]'>
                    {meetingDate.format(game.timestamp * 1000)}
                    {game.timeControl && (
                      <span className='block whitespace-nowrap min-[400px]:inline'>
                        <span className='hidden min-[400px]:inline'> · </span>
                        {formatTimeControl(game.timeControl)}
                      </span>
                    )}
                  </span>
                </span>
              </span>
              <span
                className={
                  'flex min-w-0 items-center gap-1.5 font-semibold ' +
                  (draw ? 'text-[#cdcfde]' : win ? 'text-primary' : 'text-info')
                }
              >
                <span className='size-2 shrink-0 rounded-full bg-current' />
                <span className='wrap-anywhere'>
                  {draw ? 'Draw' : winner + ' Won'}
                </span>
              </span>
              <span className='hidden text-[13px] text-[#c0c0ce] min-[541px]:block'>
                {game.finish}
              </span>
              <span className='hidden min-w-16 text-right text-[13px] text-[#c0c0ce] min-[541px]:block'>
                {game.moves && moveCount(game.moves)}
              </span>
              <ChevronDown
                size={16}
                className={open ? 'rotate-180' : ''}
              />
            </button>
            {open && (
              <GameScorecard
                game={game}
                showCompare={false}
              />
            )}
          </div>
        );
      })}
    </section>
  );
}
