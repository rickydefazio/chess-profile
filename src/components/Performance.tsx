import { Button } from '@/components/ui/button';
import type { RecordStats } from '@/types';
import { calculatePerformance } from '@/utils/calculateStats';
import StatDialog from './StatDialog';
import StatTable from './StatTable';

export default function Performance({ records }: { records: RecordStats }) {
  const { wins, draws, losses, totalGames, winPercentage } =
    calculatePerformance(records);
  const outcomes = [
    { metric: 'win', label: 'Wins', value: wins, color: 'text-success' },
    {
      metric: 'draw',
      label: 'Draws',
      value: draws,
      color: 'text-muted-foreground'
    },
    {
      metric: 'loss',
      label: 'Losses',
      value: losses,
      color: 'text-destructive'
    }
  ] as const;

  return (
    <>
      <div className='grid w-full max-w-73 grid-cols-3 divide-x rounded-2xl shadow-sm'>
        {outcomes.map(({ metric, label, value, color }) => (
          <StatDialog
            key={metric}
            title={label}
            trigger={
              <Button
                type='button'
                variant='ghost'
                className='h-auto min-w-0 flex-col gap-0 rounded-none px-1 first:rounded-l-2xl last:rounded-r-2xl py-4 text-base font-normal hover:bg-muted hover:text-foreground dark:hover:bg-muted'
              >
                <span className={color}>{label}</span>
                <span className='text-xl font-extrabold min-[360px]:text-2xl'>
                  {value}
                </span>
              </Button>
            }
          >
            <StatTable metric={metric} data={records} />
          </StatDialog>
        ))}
      </div>
      <dl className='flex w-full justify-around py-2'>
        <div>
          <dt className='text-sm text-muted-foreground'>Total games</dt>
          <dd className='text-xl font-bold'>
            {totalGames.toLocaleString('en-US')}
          </dd>
        </div>
        <div>
          <dt
            className='text-sm text-muted-foreground'
            title='Wins divided by total games, including draws'
          >
            Win percentage
          </dt>
          <dd className='text-xl font-bold'>
            {winPercentage === null ? '—' : `${winPercentage.toFixed(1)}%`}
          </dd>
        </div>
      </dl>
    </>
  );
}
