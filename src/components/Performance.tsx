import type { calculatePerformance } from '@/utils/calculateStats';

interface PerformanceProps {
  summary: ReturnType<typeof calculatePerformance>;
}

export default function Performance({ summary }: PerformanceProps) {
  const { wins, draws, losses, totalGames } = summary;
  const outcomes = [
    { label: 'Wins', value: wins, color: 'bg-success' },
    { label: 'Draws', value: draws, color: 'bg-muted-foreground' },
    { label: 'Losses', value: losses, color: 'bg-destructive' }
  ];

  return (
    <section
      aria-label='Performance'
      className='rounded-2xl border bg-panel p-3 shadow-sm sm:p-6'
    >
      <h2 className='text-lg font-semibold tracking-tight'>Performance</h2>
      {totalGames === 0 ? (
        <p className='mt-3 text-sm text-muted-foreground'>
          No games for this mode and time period.
        </p>
      ) : (
        <>
          <div
            aria-hidden='true'
            className='my-2 flex h-3 sm:my-4 overflow-hidden rounded-full sm:h-4'
          >
            {outcomes.map(({ label, value, color }) => (
              <span key={label} className={color} style={{ flex: value }} />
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
                <dd className='max-w-full text-lg font-bold tabular-nums wrap-anywhere sm:text-2xl'>
                  {value.toLocaleString('en-US')}
                </dd>
                <dd className='text-sm text-muted-foreground tabular-nums'>
                  {((value / totalGames) * 100).toFixed(1)}%
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}
