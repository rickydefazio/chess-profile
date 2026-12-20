import { outcomeColors } from '@/components/gamePresentation';
import MonthlySummary from '@/features/history/components/MonthlySummary';
import ModeSelector from '@/components/ModeSelector';
import UsernameSearch from '@/components/UsernameSearch';
import ActivityCalendar, {
  Arrows
} from '@/features/history/components/ActivityCalendar';
import GameRow, {
  GameRowsSkeleton
} from '@/features/history/components/GameRow';
import type { HistoryGame } from '@/types/domain';
import useGameArchive from '@/features/history/hooks/useGameArchive';
import useRouteUsername from '@/hooks/useRouteUsername';
import {
  defaults,
  selectGames,
  type Filters
} from '@/features/history/filters';
import { historyQuery, historySelection } from './routing';
import {
  breakdown,
  dailyStreak,
  gameCount,
  labels,
  needsPriorMonth,
  outcomes
} from './summary';
import { pageTitle } from '@/lib/pageTitle';
import {
  CalendarDays,
  ChevronDown,
  Search,
  TrendingDown,
  TrendingUp
} from 'lucide-react';
import { DateTime } from 'luxon';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { Fragment, useEffect, useRef, useState } from 'react';

export default function History() {
  const username = useRouteUsername();

  return (
    <>
      <Head>
        <title>{pageTitle('History', username || undefined)}</title>
      </Head>
      {username === null ? (
        <main
          className='flex-1'
          aria-busy='true'
        />
      ) : !username ? (
        <main className='page-surface flex flex-1 flex-col items-center justify-center gap-6 px-3'>
          <h1 className='text-3xl font-bold tracking-tight'>Game History</h1>
          <UsernameSearch
            selectedUsername=''
            compact={false}
          />
        </main>
      ) : (
        <Archive
          key={username}
          username={username}
        />
      )}
    </>
  );
}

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

const options = { shallow: true, scroll: false };

function Archive({ username }: { username: string }) {
  const router = useRouter();
  const current = DateTime.utc().startOf('month');
  const { month: monthKey, mode } = historySelection(
    router.query,
    current.toFormat('yyyy-MM')
  );
  const month = DateTime.fromISO(monthKey, { zone: 'utc', locale: 'en-US' });
  const [previous, setPrevious] = useState({ monthKey, mode });
  const [filters, setFilters] = useState<Omit<Filters, 'mode'>>(defaults);
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState<string>();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const jump = useRef<HTMLButtonElement>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const { games, error, retry } = useGameArchive(username, monthKey);
  const { day, term, color, result } = filters;
  const priorMonth =
    games && needsPriorMonth(games, day)
      ? month.minus({ months: 1 }).toFormat('yyyy-MM')
      : null;
  const priorKey = priorMonth && priorMonth >= '2000-01' ? priorMonth : null;
  const prior = useGameArchive(username, priorKey);
  const baseline = {
    games: [
      ...(day ? (games ?? []).filter(game => game.day < day) : []),
      ...(prior.games ?? [])
    ],
    pending: Boolean(priorKey) && !prior.games && !prior.error
  };

  useEffect(() => {
    const query = historyQuery(router.query, monthKey, mode);

    if (router.query.month !== monthKey || router.query.mode !== query.mode)
      void router.replace({ query }, undefined, options);
  }, [router, monthKey, mode]);

  function navigate(nextMonth: string, nextMode: Filters['mode']) {
    const query = historyQuery(router.query, nextMonth, nextMode);
    void router.push({ query }, undefined, options);
  }

  // Back and Forward can also change the month or mode.
  if (previous.monthKey !== monthKey || previous.mode !== mode) {
    setPrevious({ monthKey, mode });

    if (previous.monthKey !== monthKey) setFilters({ ...filters, day: null });

    changePage(0);
  }

  const loading = !games && !error;
  const summaryGames = (games ?? []).filter(game => !day || game.day === day);
  const { daily, period, total, start, rows } = selectGames(
    games ?? [],
    { ...filters, mode },
    page
  );
  const end = start + rows.length;

  function changePage(index: number) {
    setPage(index);
    setExpanded(undefined);
  }

  function update(changes: Partial<Omit<Filters, 'mode'>>) {
    setFilters({ ...filters, ...changes });
    changePage(0);
  }

  function selectDay(nextDay: number | null) {
    update({ day: nextDay });
    setOpen(false);

    if (jump.current?.getClientRects().length) {
      jump.current.focus({ preventScroll: true });
    } else if (nextDay === null) {
      listHeading.current?.focus({ preventScroll: true });
    }
  }

  return (
    <main className='[&_button:focus-visible]:outline-ring mx-auto w-full max-w-5xl flex-1 px-3 py-4 text-sm tabular-nums min-[360px]:px-4 sm:px-6 sm:py-6 [&_button:focus-visible]:outline-2 [&_button:focus-visible]:-outline-offset-2'>
      <div className='flex items-center justify-between gap-3'>
        <h1 className='shrink-0 text-[21px] font-bold tracking-tight sm:text-[25px]'>
          Game History
        </h1>
        <button
          onClick={() => setEditing(!editing)}
          aria-expanded={editing}
          aria-label={`Change Player @${username}`}
          className='hover:text-primary flex min-w-0 items-center gap-2 rounded-full text-[13px] font-medium text-[#c0c0ce] sm:text-sm'
        >
          <span
            aria-hidden
            className='grid size-8 shrink-0 place-items-center rounded-full bg-[#524468] text-xs font-semibold text-[#e3cbff] uppercase'
          >
            {username.slice(0, 2)}
          </span>
          <span
            className='truncate'
            title={`@${username}`}
          >
            @{username}
          </span>
        </button>
      </div>
      <p className='mt-1 text-xs text-[#c0c0ce]'>
        Rated Standard Games · Dates in UTC
      </p>
      {editing && (
        <div className='mt-3 flex justify-end'>
          <UsernameSearch
            selectedUsername={username}
            compact
            onRepeat={() => setEditing(false)}
          />
        </div>
      )}
      <div className='my-3 flex flex-col justify-between gap-2 sm:my-4 md:flex-row md:items-center'>
        <ModeSelector
          compact
          aria-label='Game Format'
          value={mode}
          onValueChange={next => navigate(monthKey, next)}
        />
        <div className='grid grid-cols-2 gap-2 md:flex md:flex-1 md:justify-end'>
          <button
            ref={jump}
            className='bg-panel flex h-10.5 w-full items-center justify-center gap-2 rounded-xl border px-1 text-xs sm:px-3 sm:text-sm md:hidden'
            aria-expanded={open}
            aria-controls='dates'
            onClick={() => setOpen(!open)}
          >
            <CalendarDays
              size={16}
              className='max-[379px]:hidden'
            />
            {day
              ? month.set({ day }).toFormat('LLLL d, yyyy')
              : month.toFormat('LLLL yyyy')}
            <ChevronDown
              size={16}
              className={open ? 'rotate-180' : ''}
            />
          </button>
          <label className='bg-panel focus-within:outline-ring flex h-10.5 min-w-0 flex-1 items-center gap-2 rounded-xl border border-white/15 px-2 focus-within:outline-2 md:max-w-42 lg:max-w-50 lg:px-3'>
            <Search className='size-4 shrink-0 text-[#c0c0ce]' />
            <input
              aria-label='Find Opponent'
              type='search'
              placeholder='Opponent'
              autoComplete='off'
              value={term}
              onChange={e => update({ term: e.target.value })}
              className='h-full w-full min-w-0 text-base outline-none placeholder:text-[#c0c0ce] max-sm:placeholder:text-[13px] sm:text-sm'
            />
          </label>
          <label className='relative flex items-center'>
            <select
              aria-label='Color'
              className='bg-panel focus-visible:outline-ring h-10.5 w-full cursor-pointer appearance-none rounded-xl border border-white/15 pr-8 pl-3 font-medium focus-visible:outline-2'
              value={color}
              onChange={e =>
                update({ color: e.target.value as Filters['color'] })
              }
            >
              <option value='all'>All Colors</option>
              <option value='white'>White</option>
              <option value='black'>Black</option>
            </select>
            <ChevronDown className='pointer-events-none absolute right-2.5 size-4' />
          </label>
          <label className='relative flex items-center'>
            <select
              aria-label='Result'
              className='bg-panel focus-visible:outline-ring h-10.5 w-full cursor-pointer appearance-none rounded-xl border border-white/15 pr-8 pl-3 font-medium focus-visible:outline-2'
              value={result}
              onChange={e =>
                update({ result: e.target.value as Filters['result'] })
              }
            >
              <option value='all'>All Results</option>
              {outcomes.map(value => (
                <option
                  key={value}
                  value={value}
                >
                  {labels[value]}
                </option>
              ))}
            </select>
            <ChevronDown className='pointer-events-none absolute right-2.5 size-4' />
          </label>
        </div>
      </div>
      {loading && (
        <span
          role='status'
          className='sr-only'
        >
          Loading games…
        </span>
      )}
      <div className='grid items-start gap-3 md:grid-cols-[minmax(252px,31%)_minmax(0,1fr)] lg:gap-4'>
        <div className='contents md:grid md:min-w-0 md:gap-3 lg:gap-4'>
          <ActivityCalendar
            status={loading ? 'loading' : error ? 'error' : 'ready'}
            month={month}
            current={current}
            daily={daily}
            day={day}
            period={period}
            open={open}
            selectDay={selectDay}
            changeMonth={next => navigate(next.toFormat('yyyy-MM'), mode)}
          />
          {summaryGames.length > 0 && (
            <MonthlySummary
              games={summaryGames}
              daily={day !== null}
              period={
                day
                  ? month.set({ day }).toFormat('LLLL d, yyyy')
                  : month.toFormat('LLLL yyyy')
              }
              baseline={baseline}
            />
          )}
        </div>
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
                onClick={() => selectDay(null)}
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
                    <h3>
                      {month.set({ day: game.day }).toFormat('ccc, LLL d')}
                    </h3>
                    <StreakMarker games={daily.get(game.day)!} />
                  </div>
                  <div className='flex shrink-0 gap-3'>
                    {breakdown(daily.get(game.day)!).map(
                      ({ outcome, count }) => (
                        <span
                          key={outcome}
                          className={outcomeColors[outcome]}
                        >
                          {count} {outcome[0].toUpperCase()}
                        </span>
                      )
                    )}
                  </div>
                </div>
              )}
              <div
                className={
                  i > 0 && rows[i - 1].day === game.day ? 'border-t' : ''
                }
              >
                <GameRow
                  game={game}
                  expanded={game.id === expanded}
                  toggle={() =>
                    setExpanded(expanded === game.id ? undefined : game.id)
                  }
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
                    onClick={() => {
                      update(defaults);

                      if (mode !== 'all') navigate(monthKey, 'all');
                    }}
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
                <Arrows
                  label='Games'
                  previous={page ? () => changePage(page - 1) : undefined}
                  next={end < total ? () => changePage(page + 1) : undefined}
                />
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
