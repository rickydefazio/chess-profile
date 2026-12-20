import { FORMAT_NOTE } from '@/features/overview/filters';
import { ChartNoAxesColumn, Flame, Percent, Swords } from 'lucide-react';
import Metric from './Metric';
import PerformanceBreakdown from './PerformanceBreakdown';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function ChartSkeleton() {
  return (
    <div className='flex h-48 flex-col justify-between gap-3 py-2 sm:h-60'>
      {Array.from({ length: 5 }, (_, i) => (
        <div
          key={i}
          className='flex items-center gap-3'
        >
          <Skeleton className='h-3 w-9' />
          <span className='flex-1 border-t' />
        </div>
      ))}
      <div className='ml-12 flex justify-between'>
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton
            key={i}
            className='h-3 w-12'
          />
        ))}
      </div>
    </div>
  );
}

export default function ProfileSkeleton() {
  return (
    <div
      role='status'
      aria-label='Loading profile'
    >
      <span className='sr-only'>Loading profile…</span>
      <div
        aria-hidden='true'
        className='space-y-3 sm:space-y-5'
      >
        <div className='bg-panel from-secondary/10 flex flex-wrap items-center gap-3 rounded-2xl border bg-linear-to-r to-transparent p-3 shadow-sm sm:gap-6 sm:p-6'>
          <div className='flex min-w-0 flex-1 basis-72 items-center gap-4 sm:gap-5'>
            <Skeleton className='size-16 shrink-0 rounded-full sm:size-22' />
            <div className='flex h-19 min-w-0 flex-1 flex-col justify-evenly'>
              <Skeleton className='h-5 w-3/4 max-w-48 sm:h-6' />
              <Skeleton className='h-3 w-1/2 max-w-28' />
              <Skeleton className='h-3 w-full max-w-60' />
            </div>
          </div>
          <div className='flex w-full gap-2 sm:w-60'>
            <Skeleton className='h-10 flex-1 rounded-xl' />
            <Skeleton className='h-10 flex-1 rounded-xl' />
          </div>
        </div>
        <div className='flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between'>
          <div className='flex gap-2 sm:w-96 md:w-112'>
            <div className='bg-navigation/25 flex flex-1 gap-1 rounded-xl border p-1'>
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton
                  key={i}
                  className='h-10 flex-1 rounded-lg'
                />
              ))}
            </div>
            <div className='bg-navigation/25 rounded-xl border p-1'>
              <Skeleton className='h-10 w-16 rounded-lg sm:w-22' />
            </div>
          </div>
          <Skeleton className='h-11 rounded-xl sm:w-41' />
        </div>
        <div className='grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-4'>
          <Metric
            label='Rating'
            icon={ChartNoAxesColumn}
            color='text-secondary'
            value={null}
          />
          <Metric
            label='Win Streak'
            icon={Flame}
            color='text-accent'
            value={null}
          />
          <Metric
            label='Games'
            icon={Swords}
            color='text-foreground'
            value={null}
          />
          <Metric
            label='Win Rate'
            icon={Percent}
            color='text-info'
            value={null}
          />
        </div>
        <p className='invisible text-xs sm:text-sm'>{FORMAT_NOTE}</p>
        <Card className='bg-panel gap-3 rounded-2xl p-3 sm:gap-5 sm:p-6'>
          <div className='h-12'>
            <h2 className='text-lg font-semibold tracking-tight'>
              Rating History
            </h2>
            <Skeleton className='mt-1 h-3 w-40' />
          </div>
          <ChartSkeleton />
        </Card>
        <PerformanceBreakdown summary={null} />
      </div>
    </div>
  );
}
