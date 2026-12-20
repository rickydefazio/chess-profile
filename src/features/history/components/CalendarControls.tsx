import { Skeleton } from '@/components/ui/skeleton';
import type { HistoryGame } from '@/types/domain';
import type { DateTime } from 'luxon';
import { useRef } from 'react';
import { gameCount } from '../summary';
import NavigationArrows from './NavigationArrows';

const levels = [
  'bg-white/2 text-[#a7a9b8]',
  'bg-[#4c4261]',
  'bg-[#665086]',
  'bg-[#a17dcc] text-navigation',
  'bg-secondary text-navigation'
];

export interface CalendarControlsProps {
  status: 'loading' | 'error' | 'ready';
  month: DateTime;
  current: DateTime;
  open: boolean;
  daily: Map<number, HistoryGame[]>;
  day: number | null;
  changeMonth: (month: DateTime) => void;
  selectDay: (day: number | null) => void;
}

export default function CalendarControls({
  status,
  month,
  current,
  open,
  daily,
  day,
  changeMonth,
  selectDay
}: CalendarControlsProps) {
  const title = month.toFormat('LLLL yyyy');
  const monthTitle = useRef<HTMLSpanElement>(null);
  const isPast = month < current;

  return (
    <div
      id='dates'
      className={`mx-auto max-w-[340px] pt-3.5 ${open ? '' : 'hidden md:block'}`}
    >
      <div className='flex items-center justify-between font-semibold tracking-tight md:text-base [&>button:last-of-type]:order-2'>
        <NavigationArrows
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
            i === 0 ? { gridColumnStart: (month.weekday % 7) + 1 } : undefined;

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
  );
}
