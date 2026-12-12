import type { ReactElement, ReactNode } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger
} from '@/components/ui/dialog';

interface StatDialogProps {
  title: string;
  trigger: ReactElement;
  children: ReactNode;
}

export default function StatDialog({
  title,
  trigger,
  children
}: StatDialogProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className='max-h-[90dvh] w-80 overflow-y-auto rounded-2xl border bg-panel text-center text-popover-foreground sm:max-w-sm'
      >
        <DialogTitle className='text-xl font-bold text-secondary'>
          {title}
        </DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}
