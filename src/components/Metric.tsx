import { ChevronRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import StatDialog from './StatDialog';

interface MetricProps {
  label: string;
  value: string;
  icon: LucideIcon;
  color: string;
  filled?: boolean;
  children?: ReactNode;
}

export default function Metric({
  label,
  value,
  icon: Icon,
  color,
  filled,
  children
}: MetricProps) {
  const panel =
    'min-w-0 rounded-2xl border bg-panel p-3 text-left shadow-sm sm:p-5';
  const content = (
    <>
      <span className='flex items-center gap-1.5 text-sm font-medium text-muted-foreground'>
        <Icon
          fill={filled ? 'currentColor' : 'none'}
          className={`size-4 shrink-0 ${color}`}
        />
        {label}
        {children && <ChevronRight className='ml-auto size-4' />}
      </span>
      <span
        className={`mt-1 block text-xl sm:mt-2 font-bold tracking-tight tabular-nums wrap-anywhere min-[360px]:text-2xl sm:text-3xl ${color}`}
      >
        {value}
      </span>
    </>
  );

  if (!children) return <div className={panel}>{content}</div>;

  return (
    <StatDialog
      title={label}
      trigger={
        <button
          type='button'
          className={`${panel} transition-colors hover:border-secondary/50 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring`}
        >
          {content}
        </button>
      }
    >
      {children}
    </StatDialog>
  );
}
