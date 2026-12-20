import { Timer, Trophy } from 'lucide-react';
import type { PlayerStats } from '@/types/domain';
import Metric from './Metric';

export default function PuzzleMetrics({ stats }: { stats: PlayerStats }) {
  const highest = stats.tactics?.highest;
  const best = stats.puzzleRush?.best;
  const attempts = best?.totalAttempts;

  return (
    <section
      aria-label='Puzzle Statistics'
      className='grid grid-cols-2 gap-2 sm:gap-4 max-[380px]:[&_svg]:hidden'
    >
      <Metric
        label='Highest Rated'
        value={highest?.rating?.toLocaleString('en-US') ?? '—'}
        detail={
          highest?.date
            ? new Date(highest.date * 1000).toLocaleDateString('en-US', {
                dateStyle: 'medium',
                timeZone: 'UTC'
              })
            : undefined
        }
        icon={Trophy}
        color='text-secondary'
      />
      <Metric
        label='Best Puzzle Rush'
        value={best?.score?.toLocaleString('en-US') ?? '—'}
        detail={
          attempts == null
            ? undefined
            : `${attempts} ${attempts === 1 ? 'Attempt' : 'Attempts'}`
        }
        icon={Timer}
        color='text-accent'
      />
    </section>
  );
}
