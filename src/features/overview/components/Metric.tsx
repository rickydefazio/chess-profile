import type { LucideIcon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

interface MetricProps {
  label: string;
  value: string | null;
  detail?: string;
  icon: LucideIcon;
  color: string;
  filled?: boolean;
}

export default function Metric({
  label,
  value,
  detail,
  icon: Icon,
  color,
  filled
}: MetricProps) {
  return (
    <div className='bg-panel @container min-w-0 rounded-2xl border p-3 text-left shadow-sm max-[360px]:px-2 sm:p-5'>
      <span className='text-muted-foreground flex items-center gap-1.5 text-sm font-medium'>
        <Icon
          fill={filled ? 'currentColor' : 'none'}
          className={`size-4 shrink-0 ${color}`}
        />
        {label}
      </span>
      <span
        aria-busy={value === null}
        className={`mt-1 block text-xl font-bold tracking-tight wrap-anywhere tabular-nums min-[360px]:text-2xl sm:mt-2 sm:text-3xl ${color}`}
      >
        {value ?? (
          <span className='flex h-lh items-center'>
            <span className='sr-only'>Loading…</span>
            <Skeleton className='h-[70%] w-20 max-w-full' />
          </span>
        )}
      </span>
      {(detail || value === null) && (
        <span className='text-muted-foreground mt-1 block text-xs text-balance @max-[8.5rem]:tracking-tight @min-[10rem]:text-sm'>
          {detail ?? <Skeleton className='h-lh w-24 max-w-full' />}
        </span>
      )}
    </div>
  );
}
