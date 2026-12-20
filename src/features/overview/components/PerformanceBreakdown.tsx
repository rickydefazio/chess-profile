import type { calculatePerformance } from '@/domain/statistics';
import { Skeleton } from '@/components/ui/skeleton';

interface PerformanceBreakdownProps {
  summary: ReturnType<typeof calculatePerformance> | null;
}

export default function PerformanceBreakdown({
  summary
}: PerformanceBreakdownProps) {
  return (
    <section
      aria-label='Performance'
      className='bg-panel rounded-2xl border p-3 shadow-sm sm:p-6'
    >
      <h2 className='text-lg font-semibold tracking-tight'>Performance</h2>
      {!summary ? (
        <>
          <Skeleton className='my-2 h-3 rounded-full sm:my-4 sm:h-4' />
          <div className='grid grid-cols-3 divide-x'>
            {['Wins', 'Draws', 'Losses'].map(label => (
              <div
                key={label}
                className='flex h-19 flex-col items-center justify-evenly sm:h-24'
              >
                <Skeleton className='h-3 w-14' />
                <Skeleton className='h-5 w-10 sm:h-6' />
                <Skeleton className='h-3 w-12' />
              </div>
            ))}
          </div>
        </>
      ) : summary.totalGames === 0 ? (
        <p className='text-muted-foreground mt-3 text-sm'>
          No games for this format and time period.
        </p>
      ) : (
        <Breakdown {...summary} />
      )}
    </section>
  );
}

function Breakdown({
  wins,
  draws,
  losses,
  totalGames
}: ReturnType<typeof calculatePerformance>) {
  const outcomes = [
    { label: 'Wins', value: wins, color: 'bg-success' },
    { label: 'Draws', value: draws, color: 'bg-muted-foreground' },
    { label: 'Losses', value: losses, color: 'bg-destructive' }
  ];

  return (
    <>
      <div
        aria-hidden='true'
        className='my-2 flex h-3 overflow-hidden rounded-full sm:my-4 sm:h-4'
      >
        {outcomes.map(({ label, value, color }) => (
          <span
            key={label}
            className={color}
            style={{ flex: value }}
          />
        ))}
      </div>
      <dl className='grid grid-cols-3 divide-x'>
        {outcomes.map(({ label, value, color }) => (
          <div
            key={label}
            className='flex min-w-0 flex-col items-center py-1 sm:gap-1 sm:py-2'
          >
            <dt className='flex items-center gap-1.5 text-sm font-medium'>
              <span className={`size-2 rounded-full ${color}`} />
              {label}
            </dt>
            <dd className='max-w-full text-lg font-bold wrap-anywhere tabular-nums sm:text-2xl'>
              {value.toLocaleString('en-US')}
            </dd>
            <dd className='text-muted-foreground text-sm tabular-nums'>
              {((value / totalGames) * 100).toFixed(1)}%
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}
