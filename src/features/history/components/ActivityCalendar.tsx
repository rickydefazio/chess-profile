import { outcomeColors } from '@/components/gamePresentation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { DateTime } from 'luxon';
import { useRef } from 'react';
import type { HistoryGame } from '@/types/domain';
import { breakdown, gameCount, labels } from '../summary';
import { Skeleton } from '@/components/ui/skeleton';

const levels = [
  'bg-white/2 text-[#a7a9b8]',
  'bg-[#4c4261]',
  'bg-[#665086]',
  'bg-[#a17dcc] text-navigation',
  'bg-secondary text-navigation'
];

export function Arrows({
  label,
  previous,
  next
}: {
  label: string;
  previous?: () => void;
  next?: () => void;
}) {
  const style =
    'grid size-8.5 place-items-center rounded-lg enabled:hover:bg-white/5 disabled:opacity-30';

  return (
    <>
      <button
        className={style}
        disabled={!previous}
        onClick={previous}
        aria-label={'Previous ' + label}
      >
        <ChevronLeft size={16} />
      </button>
      <button
        className={style}
        disabled={!next}
        onClick={next}
        aria-label={'Next ' + label}
      >
        <ChevronRight size={16} />
      </button>
    </>
  );
}

const singularLabels = { win: 'Win', draw: 'Draw', loss: 'Loss' };

function RecordBar({ games }: { games: HistoryGame[] }) {
  const stats = breakdown(games);

  return (
    <>
      <div
        aria-hidden
        className='my-2 flex h-1.75 gap-0.5 overflow-hidden rounded-full empty:bg-white/10 md:my-3'
      >
        {stats.map(
          ({ outcome, count }) =>
            count > 0 && (
              <span
                key={outcome}
                className={`bg-current ${outcomeColors[outcome]}`}
                style={{ flex: count }}
              />
            )
        )}
      </div>
      <div className='grid grid-cols-3 text-center text-xs'>
        {stats.map(({ outcome, count, rate }) => (
          <div key={outcome}>
            <span
              className={`block text-lg font-semibold tracking-tight ${outcomeColors[outcome]}`}
            >
              {rate}
            </span>
            {count} {count === 1 ? singularLabels[outcome] : labels[outcome]}
          </div>
        ))}
      </div>
    </>
  );
}

interface ActivityProps {
  status: 'loading' | 'error' | 'ready';
  month: DateTime;
  current: DateTime;
  open: boolean;
  daily: Map<number, HistoryGame[]>;
  period: HistoryGame[];
  day: number | null;
  changeMonth: (month: DateTime) => void;
  selectDay: (day: number | null) => void;
}

export default function ActivityCalendar({
  status,
  month,
  current,
  open,
  daily,
  period,
  day,
  changeMonth,
  selectDay
}: ActivityProps) {
  const title = month.toFormat('LLLL yyyy');
  const monthTitle = useRef<HTMLSpanElement>(null);
  const isPast = month < current;

  return (
    <section
      aria-label='Activity and Results'
      className={`bg-panel rounded-2xl border px-3 lg:px-3.5 ${status === 'error' && !open ? 'max-md:hidden' : ''}`}
    >
      <div
        id='dates'
        className={`mx-auto max-w-[340px] pt-3.5 ${open ? '' : 'hidden md:block'}`}
      >
        <div className='flex items-center justify-between font-semibold tracking-tight md:text-base [&>button:last-of-type]:order-2'>
          <Arrows
            label='Month'
            previous={
              month.toFormat('yyyy-MM') === '2000-01'
                ? undefined
                : () => changeMonth(month.minus({ months: 1 }))
            }
            next={
              isPast ? () => changeMonth(month.plus({ months: 1 })) : undefined
            }
          />
          <span
            ref={monthTitle}
            tabIndex={-1}
            aria-live='polite'
          >
            {title}
          </span>
        </div>
        <div className='mt-3 grid grid-cols-7 gap-1'>
          {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => (
            <span
              key={d}
              className='pb-1 text-center text-[11px] text-[#c0c0ce]'
            >
              {d}
            </span>
          ))}
          {Array.from({ length: month.daysInMonth! }, (_, i) => {
            const n = i + 1;
            const style =
              i === 0
                ? { gridColumnStart: (month.weekday % 7) + 1 }
                : undefined;

            if (status === 'loading')
              return (
                <Skeleton
                  key={n}
                  style={style}
                  className='aspect-square rounded-[7px]'
                />
              );

            if (status === 'error')
              return (
                <span
                  key={n}
                  style={style}
                  className='text-muted-foreground grid aspect-square place-items-center text-[13px]'
                >
                  {n}
                </span>
              );

            const count = daily.get(n)?.length ?? 0;
            const label =
              month.set({ day: n }).toFormat('LLLL d, yyyy') +
              ' · ' +
              gameCount(count);

            return (
              <button
                key={n}
                style={style}
                aria-label={label}
                title={label}
                aria-pressed={day === n}
                disabled={!count && day !== n}
                onClick={() => selectDay(day === n ? null : n)}
                className={`enabled:hover:ring-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:ring-primary aria-pressed:ring-offset-panel grid aspect-square place-items-center rounded-[7px] text-[13px] font-medium focus-visible:outline-offset-2 enabled:hover:ring-2 aria-pressed:ring aria-pressed:ring-offset-2 ${levels[Math.min(4, Math.ceil(count / 2))]}`}
              >
                {n}
              </button>
            );
          })}
        </div>
        <div className='@container flex min-h-12 flex-wrap items-center justify-center gap-2 border-b'>
          <div className='flex items-center gap-1.5 text-xs text-[#c0c0ce] @max-[256px]:gap-1'>
            Fewer
            {levels.slice(1).map(level => (
              <span
                key={level}
                className={`size-3 rounded-[3px] ${level}`}
              />
            ))}
            More
          </div>
          {isPast && (
            <button
              className='bg-primary/10 text-primary hover:bg-primary/20 ml-auto h-8 rounded-lg px-3 text-[13px] font-medium whitespace-nowrap @max-[256px]:px-2 @max-[256px]:text-xs'
              title='This Month'
              onClick={() => {
                changeMonth(current);
                monthTitle.current?.focus({ preventScroll: true });
              }}
            >
              This Month
            </button>
          )}
        </div>
      </div>
      {status === 'loading' ? (
        <div className='py-3 md:py-4'>
          <div className='flex h-5 items-center justify-between'>
            <Skeleton className='h-3 w-16' />
            <Skeleton className='h-3 w-1/2' />
          </div>
          <Skeleton className='my-2 h-1.75 rounded-full md:my-3' />
          <div className='grid grid-cols-3'>
            {['Wins', 'Draws', 'Losses'].map(label => (
              <div
                key={label}
                className='flex h-11 flex-col items-center justify-around'
              >
                <Skeleton className='h-4 w-10' />
                <Skeleton className='h-3 w-14' />
              </div>
            ))}
          </div>
        </div>
      ) : status === 'error' ? null : (
        <div
          aria-live='polite'
          aria-atomic='true'
          className='py-3 text-[13px] text-[#c0c0ce] md:py-4'
        >
          <div className='flex flex-wrap items-center justify-between gap-1'>
            <strong className='text-foreground font-semibold'>
              {month.monthLong} {day}
            </strong>
            <span>
              {gameCount(period.length)}
              {!day &&
                ` · ${daily.size} Active Day${daily.size === 1 ? '' : 's'}`}
            </span>
          </div>
          <RecordBar games={period} />
        </div>
      )}
    </section>
  );
}
