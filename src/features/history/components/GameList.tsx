import { outcomeColors } from '@/components/gamePresentation';
import type { HistoryGame } from '@/types/domain';
import { TrendingDown, TrendingUp } from 'lucide-react';
import type { DateTime } from 'luxon';
import { Fragment, type Ref } from 'react';
import type { selectGames } from '../filters';
import type useGameArchive from '../hooks/useGameArchive';
import type useHistoryFilters from '../hooks/useHistoryFilters';
import { breakdown, dailyStreak, gameCount } from '../summary';
import GameRow, { GameRowsSkeleton } from './GameRow';
import NavigationArrows from './NavigationArrows';

function StreakMarker({ games }: { games: HistoryGame[] }) {
  const streak = dailyStreak(games);

  if (!streak) return null;

  const { outcome, count } = streak;
  const Icon = outcome === 'win' ? TrendingUp : TrendingDown;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-current/10 px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${outcomeColors[outcome]}`}
    >
      <Icon
        aria-hidden
        size={14}
      />
      {count}-game {outcome} streak
    </span>
  );
}

export default function GameList({
  archive,
  selection,
  list,
  month,
  day,
  listHeading,
  showMonth
}: {
  archive: ReturnType<typeof useGameArchive>;
  selection: ReturnType<typeof selectGames>;
  list: ReturnType<typeof useHistoryFilters>['list'];
  month: DateTime;
  day: number | null;
  listHeading: Ref<HTMLHeadingElement>;
  showMonth: () => void;
}) {
  const { games, error, retry } = archive;
  const loading = !games && !error;
  const { page, changePage, expanded, toggleGame, clearFilters } = list;
  const { daily, period, total, start, rows } = selection;
  const end = start + rows.length;

  return (
    <section
      className='bg-panel overflow-hidden rounded-2xl border'
      aria-label='Game List'
      aria-busy={loading}
    >
      <div className='flex min-h-13 items-center justify-between gap-2 px-3 py-2 sm:min-h-15 lg:px-4'>
        <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
          <h2
            ref={listHeading}
            tabIndex={-1}
            className='focus-visible:outline-ring rounded text-[17px] font-semibold tracking-tight focus-visible:outline-2'
          >
            {day ? month.monthLong + ' ' + day : 'Games'}{' '}
          </h2>
          {day && <StreakMarker games={period} />}
        </div>
        {day ? (
          <button
            onClick={showMonth}
            className='text-primary shrink-0 p-1 text-[13px] font-medium hover:underline'
          >
            Full Month
          </button>
        ) : rows.length > 0 ? (
          <span className='text-xs text-[#c0c0ce]'>Newest First</span>
        ) : null}
      </div>
      {rows.map((game, i) => (
        <Fragment key={game.id}>
          {!day && rows[i - 1]?.day !== game.day && (
            <div className='bg-background flex items-center justify-between gap-2 border-y border-white/5 px-3 py-2 text-xs font-medium lg:px-4'>
              <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                <h3>{month.set({ day: game.day }).toFormat('ccc, LLL d')}</h3>
                <StreakMarker games={daily.get(game.day)!} />
              </div>
              <div className='flex shrink-0 gap-3'>
                {breakdown(daily.get(game.day)!).map(({ outcome, count }) => (
                  <span
                    key={outcome}
                    className={outcomeColors[outcome]}
                  >
                    {count} {outcome[0].toUpperCase()}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div
            className={i > 0 && rows[i - 1].day === game.day ? 'border-t' : ''}
          >
            <GameRow
              game={game}
              expanded={game.id === expanded}
              toggle={() => toggleGame(game.id)}
            />
          </div>
        </Fragment>
      ))}
      {loading && <GameRowsSkeleton />}
      {!loading && !rows.length && (
        <div className='px-4 pt-6 pb-14 text-center'>
          {error ? (
            <>
              <p role='alert'>{error}</p>
              <button
                className='text-primary mt-2 p-1 hover:underline'
                onClick={retry}
              >
                Try Again
              </button>
            </>
          ) : !games?.length ? (
            <p role='status'>No Rated Standard Games This Month.</p>
          ) : (
            <>
              <p role='status'>No Matching Games.</p>
              <button
                className='text-primary mt-2 p-1 hover:underline'
                onClick={clearFilters}
              >
                Clear Filters
              </button>
            </>
          )}
        </div>
      )}
      {rows.length > 0 && (
        <div className='flex items-center justify-between border-t px-3 py-2.5 text-[13px] text-[#c0c0ce] lg:px-4'>
          <span aria-live='polite'>
            {`${start + 1}–${end} of ${gameCount(total)}`}
          </span>
          <div className='flex gap-2 [&>button]:border'>
            <NavigationArrows
              label='Games'
              previous={page ? () => changePage(page - 1) : undefined}
              next={end < total ? () => changePage(page + 1) : undefined}
            />
          </div>
        </div>
      )}
    </section>
  );
}
