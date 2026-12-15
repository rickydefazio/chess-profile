import { cn } from 'cn';
import type { LucideIcon } from 'lucide-react';
import { Skeleton } from './ui/skeleton';

interface MetricProps {
  label: string;
  value: string | null;
  detail?: string;
  icon: LucideIcon;
  color: string;
  filled?: boolean;
  className?: string;
}

export default function Metric({
  label,
  value,
  detail,
  icon: Icon,
  color,
  filled,
  className
}: MetricProps) {
  return (
    <div
      className={cn(
        'min-w-0 rounded-2xl border bg-panel p-3 text-left shadow-sm sm:p-5',
        className
      )}
    >
      <span className='flex items-center gap-1.5 text-sm font-medium text-muted-foreground'>
        <Icon
          fill={filled ? 'currentColor' : 'none'}
          className={`size-4 shrink-0 ${color}`}
        />
        {label}
      </span>
      <span
        className={`mt-1 block text-xl sm:mt-2 font-bold tracking-tight tabular-nums wrap-anywhere min-[360px]:text-2xl sm:text-3xl ${color}`}
      >
        {value ?? (
          <span className='flex h-lh items-center'>
            <Skeleton className='h-[70%] w-20 max-w-full' />
          </span>
        )}
      </span>
      {detail && (
        <span className='mt-1 block text-xs text-muted-foreground sm:text-sm'>
          {detail}
        </span>
      )}
    </div>
  );
}
