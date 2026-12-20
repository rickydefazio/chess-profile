import UsernameSearch from '@/components/UsernameSearch';
import { selectGames } from '@/features/history/filters';
import useGameArchive from '@/features/history/hooks/useGameArchive';
import useHistoryFilters from '../hooks/useHistoryFilters';
import { needsPriorMonth } from '../summary';
import { useRef, useState } from 'react';
import ActivityCalendar from './ActivityCalendar';
import ArchiveFilters from './ArchiveFilters';
import GameList from './GameList';
import MonthlySummary from './MonthlySummary';

export default function ArchiveView({ username }: { username: string }) {
  const {
    current,
    month,
    monthKey,
    filters,
    update,
    changeMode,
    changeMonth,
    list
  } = useHistoryFilters();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const jump = useRef<HTMLButtonElement>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);
  const archive = useGameArchive(username, monthKey);
  const { games, error } = archive;
  const { day } = filters;
  const dateLabel = day
    ? month.set({ day }).toFormat('LLLL d, yyyy')
    : month.toFormat('LLLL yyyy');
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

  const loading = !games && !error;
  const summaryGames = (games ?? []).filter(game => !day || game.day === day);
  const selection = selectGames(games ?? [], filters, list.page);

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
      <ArchiveFilters
        filters={filters}
        changeMode={changeMode}
        update={update}
        dateLabel={dateLabel}
        open={open}
        toggleCalendar={() => setOpen(!open)}
        jump={jump}
      />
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
            daily={selection.daily}
            day={day}
            period={selection.period}
            open={open}
            selectDay={selectDay}
            changeMonth={changeMonth}
          />
          {summaryGames.length > 0 && (
            <MonthlySummary
              games={summaryGames}
              daily={day !== null}
              period={dateLabel}
              baseline={baseline}
            />
          )}
        </div>
        <GameList
          archive={archive}
          selection={selection}
          list={list}
          month={month}
          day={day}
          listHeading={listHeading}
          showMonth={() => selectDay(null)}
        />
      </div>
    </main>
  );
}
