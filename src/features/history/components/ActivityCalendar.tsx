import { outcomeColors } from '@/components/gamePresentation';
import { Skeleton } from '@/components/ui/skeleton';
import type { HistoryGame } from '@/types/domain';
import { breakdown, gameCount, labels } from '../summary';
import CalendarControls, {
  type CalendarControlsProps
} from './CalendarControls';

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

export default function ActivityCalendar({
  period,
  ...calendar
}: CalendarControlsProps & { period: HistoryGame[] }) {
  const { status, open, month, day, daily } = calendar;

  return (
    <section
      aria-label='Activity and Results'
      className={`bg-panel rounded-2xl border px-3 lg:px-3.5 ${status === 'error' && !open ? 'max-md:hidden' : ''}`}
    >
      <CalendarControls {...calendar} />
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
