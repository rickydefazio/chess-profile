import { outcomeColors } from '@/components/gamePresentation';
import { useMemo } from 'react';
import { BookOpen, TrendingUp, Users } from 'lucide-react';
import type { HistoryGame } from '@/types/domain';
import { gameModeLabel } from '@/domain/modes';
import { gameCount, monthlySummary } from '../summary';
import { Skeleton } from '@/components/ui/skeleton';

export default function MonthlySummary({
  games,
  period,
  daily,
  baseline
}: {
  games: HistoryGame[];
  period: string;
  daily: boolean;
  baseline?: { games: HistoryGame[]; pending: boolean };
}) {
  const { ratings, opponent, opening } = useMemo(
    () => monthlySummary(games, baseline),
    [games, baseline]
  );
  const label = 'flex items-center gap-1.5 text-xs font-medium text-[#c0c0ce]';

  return (
    <section
      aria-label={period + ' Summary'}
      className='bg-panel rounded-2xl border'
    >
      <div className='p-3 lg:px-4'>
        <h2
          className={label}
          title={
            daily
              ? 'Change from the rating at the end of the previous day'
              : 'Change from the rating at the end of the previous month'
          }
        >
          <TrendingUp
            size={15}
            className='text-primary'
          />
          {period} Rating Change
        </h2>
        <div
          className='mt-2 flex justify-between gap-2 text-[13px] md:flex-col lg:text-sm'
          aria-busy={ratings.some(rating => rating.pending)}
        >
          {ratings.some(rating => rating.pending) && (
            <span className='sr-only'>Loading rating change…</span>
          )}
          {ratings.map(({ mode, change, pending }) => (
            <span
              key={mode}
              className='md:flex md:justify-between'
            >
              {gameModeLabel(mode)}{' '}
              {pending ? (
                <Skeleton className='inline-block h-4 w-7 align-middle' />
              ) : (
                <strong
                  className={
                    !change
                      ? outcomeColors.draw
                      : change > 0
                        ? outcomeColors.win
                        : outcomeColors.loss
                  }
                >
                  {change === null ? '—' : change > 0 ? '+' + change : change}
                </strong>
              )}
            </span>
          ))}
        </div>
      </div>
      {[
        { title: 'Most Played Opponent', Icon: Users, entry: opponent },
        { title: 'Most Common Opening', Icon: BookOpen, entry: opening }
      ].map(({ title, Icon, entry }) => (
        <div
          key={title}
          className='grid min-w-0 grid-cols-[1fr_auto] items-center justify-between gap-x-2 gap-y-1 border-t px-3 py-2 md:py-2.5 lg:px-4'
        >
          <h2 className={label}>
            <Icon
              size={15}
              className='text-primary'
            />
            {title}
          </h2>
          <div className='contents text-[13px] lg:text-sm'>
            <span
              className='col-span-2 font-semibold wrap-anywhere max-md:text-balance'
              title={entry?.name}
            >
              {entry?.name ?? '—'}
            </span>
            {entry && (
              <span className='col-start-2 row-start-1 shrink-0 text-xs text-[#c0c0ce]'>
                {gameCount(entry.count)}
              </span>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}
