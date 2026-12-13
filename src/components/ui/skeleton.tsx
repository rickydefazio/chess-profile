import { cn } from 'cn';
import type { ComponentProps } from 'react';

export function Skeleton({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      {...props}
      aria-hidden='true'
      data-slot='skeleton'
      className={cn(
        'block rounded-md bg-white/10 motion-safe:animate-pulse',
        className
      )}
    />
  );
}
