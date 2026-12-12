import type { RecordStats } from '@/types';
import type { calculatePerformance } from '@/utils/calculateStats';
import { ChevronRight } from 'lucide-react';
import StatDialog from './StatDialog';
import StatTable from './StatTable';

interface PerformanceProps {
  records: RecordStats;
  summary: ReturnType<typeof calculatePerformance>;
}

export default function Performance({ records, summary }: PerformanceProps) {
  const { wins, draws, losses, totalGames } = summary;
  const outcomes = [
    { metric: 'win', label: 'Wins', value: wins, color: 'bg-success' },
    {
      metric: 'draw',
      label: 'Draws',
      value: draws,
      color: 'bg-muted-foreground'
    },
    { metric: 'loss', label: 'Losses', value: losses, color: 'bg-destructive' }
  ] as const;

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
            {outcomes.map(({ metric, value, color }) => (
              <span key={metric} className={color} style={{ flex: value }} />
            ))}
          </div>
          <div className='grid grid-cols-3 divide-x'>
            {outcomes.map(({ metric, label, value, color }) => (
              <StatDialog
                key={metric}
                title={label}
                trigger={
                  <button
                    type='button'
                    className='flex min-w-0 flex-col items-center gap-0 py-1 sm:gap-1 sm:py-2 transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring'
                  >
                    <span className='flex items-center gap-1.5 text-sm font-medium'>
                      <span className={`size-2 rounded-full ${color}`} />
                      {label}
                      <ChevronRight className='hidden size-4 text-muted-foreground sm:block' />
                    </span>
                    <span className='max-w-full text-lg font-bold tabular-nums wrap-anywhere sm:text-2xl'>
                      {value.toLocaleString('en-US')}
                    </span>
                    <span className='text-sm text-muted-foreground tabular-nums'>
                      {((value / totalGames) * 100).toFixed(1)}%
                    </span>
                  </button>
                }
              >
                <StatTable metric={metric} data={records} />
              </StatDialog>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
