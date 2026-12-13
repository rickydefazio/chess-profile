import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { DateTime } from 'luxon';
import type { HistoryGame } from '@/types';
import { breakdown, gameCount, labels } from '@/utils/history';
import { Skeleton } from '@/components/ui/skeleton';

const levels = [
  'bg-white/2 text-[#a7a9b8]',
  'bg-[#4c4261]',
  'bg-[#665086]',
  'bg-[#a17dcc] text-navigation',
  'bg-secondary text-navigation'
];
export const colors = {
  win: 'text-[#65ee98]',
  draw: 'text-[#cdcfde]',
  loss: 'text-[#ff8587]'
};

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
                className={`bg-current ${colors[outcome]}`}
                style={{ flex: count }}
              />
            )
        )}
      </div>
      <div className='grid grid-cols-3 text-center text-xs'>
        {stats.map(({ outcome, count, rate }) => (
          <div key={outcome}>
            <span
              className={`block text-lg font-semibold tracking-tight ${colors[outcome]}`}
            >
              {rate}
            </span>
            {count} {count === 1 ? outcome : labels[outcome].toLowerCase()}
          </div>
        ))}
      </div>
    </>
  );
}

interface ActivityProps {
  status: 'loading' | 'error' | 'ready';
  month: DateTime;
  latest: boolean;
  open: boolean;
  daily: Map<number, HistoryGame[]>;
  period: HistoryGame[];
  day: number | null;
  changeMonth: (offset: number) => void;
  selectDay: (day: number | null) => void;
}

export default function Activity({
  status,
  month,
  latest,
  open,
  daily,
  period,
  day,
  changeMonth,
  selectDay
}: ActivityProps) {
  const title = month.toFormat('LLLL yyyy');
  return (
    <section
      aria-label='Activity and Results'
      className={`rounded-2xl border bg-panel px-3 lg:px-3.5 ${status === 'error' && !open ? 'max-md:hidden' : ''}`}
    >
      <div
        id='dates'
        className={`mx-auto max-w-[340px] pt-3.5 ${open ? '' : 'hidden md:block'}`}
      >
        <div className='flex items-center justify-between font-semibold tracking-tight md:text-base [&>button:last-of-type]:order-2'>
          <Arrows
            label='month'
            previous={
              month.toFormat('yyyy-MM') === '2000-01'
                ? undefined
                : () => changeMonth(-1)
            }
            next={latest ? undefined : () => changeMonth(1)}
          />
          <span aria-live='polite'>{title}</span>
        </div>
        <div className='mt-3 mb-4 grid grid-cols-7 gap-1'>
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
                  className='grid aspect-square place-items-center text-[13px] text-muted-foreground'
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
                className={`grid aspect-square place-items-center rounded-[7px] text-[13px] font-medium enabled:hover:ring-2 enabled:hover:ring-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:ring aria-pressed:ring-primary aria-pressed:ring-offset-2 aria-pressed:ring-offset-panel focus-visible:outline-offset-2 ${levels[Math.min(4, Math.ceil(count / 2))]}`}
              >
                {n}
              </button>
            );
          })}
        </div>
        <div className='flex items-center justify-center gap-1.5 border-b pb-4 text-xs text-[#c0c0ce]'>
          Fewer Games
          {levels.slice(1).map(level => (
            <span key={level} className={`size-3 rounded-[3px] ${level}`} />
          ))}
          More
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
            <strong className='font-semibold text-foreground'>
              {month.monthLong} {day}
            </strong>
            <span>
              {gameCount(period.length)}
              {!day &&
                ` · ${daily.size} active day${daily.size === 1 ? '' : 's'}`}
            </span>
          </div>
          <RecordBar games={period} />
        </div>
      )}
    </section>
  );
}
