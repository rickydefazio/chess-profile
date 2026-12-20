import { Skeleton } from '@/components/ui/skeleton';
import type { Archive } from '@/features/compare/hooks/useCompareArchive';
import type { ComparePlayer } from '@/features/compare/hooks/useCompareProfile';
import type { GameMode } from '@/types/domain';
import { calculateMatchForecast } from '../forecast';
import { headToHead } from '../games';
import { COMPARE_PERIODS, type Period } from '../periods';
import { gameModeLabel } from '@/domain/modes';
import { ArrowRight, ChevronDown, Info, Sparkles, Swords } from 'lucide-react';
import { useRef, useState } from 'react';
import { ArchiveError, Meetings } from './GameList';

type Match = { first: ComparePlayer; second: ComparePlayer; mode: GameMode };
const panel =
  'min-w-0 rounded-2xl border bg-panel px-3 pt-1.5 pb-4 sm:px-5 sm:pt-2 sm:pb-5';
const header =
  'flex min-h-11 items-center justify-between gap-1 text-xs text-[#c0c0ce] sm:text-[13px]';
const metrics =
  'mt-2 grid grid-cols-[1fr_auto_1fr] items-start gap-1 text-xs text-[#cdcfde] sm:text-[13px]';
const figure = 'text-2xl leading-tight font-bold tracking-tight lg:text-[32px]';
const message = 'py-4 text-center text-[13px] text-[#cdcfde]';

function ResultsSkeleton({ forecast = false }: { forecast?: boolean }) {
  return (
    <div role='status'>
      <span className='sr-only'>
        {forecast ? 'Loading ratings…' : 'Loading head-to-head results…'}
      </span>
      <div className={metrics}>
        {['left', 'center', 'right'].map(position =>
          forecast && position === 'center' ? (
            <Skeleton
              key={position}
              className='h-3 w-20 self-center'
            />
          ) : (
            <div
              key={position}
              className='flex flex-col items-center first:items-start last:items-end'
            >
              <div className={'flex h-lh items-center ' + figure}>
                <Skeleton className='h-5 w-10 lg:h-7 lg:w-14' />
              </div>
              <div className='mt-1 flex h-lh items-center'>
                <Skeleton className='h-3 w-16' />
              </div>
            </div>
          )
        )}
      </div>
      <Skeleton className='mt-3.5 h-2.5 rounded-full' />
    </div>
  );
}

function Metric({
  value,
  label,
  points = false
}: {
  value: number;
  label: string;
  points?: boolean;
}) {
  return (
    <div className='first:[&>strong]:text-primary last:[&>strong]:text-info min-w-0 text-center first:text-left last:text-right'>
      <strong className={'block ' + figure}>
        {points ? (
          <>
            {value.toFixed(1)}
            <span className='text-sm'> Pts</span>
          </>
        ) : (
          value
        )}
      </strong>
      <span className='mt-1 block wrap-anywhere'>{label}</span>
    </div>
  );
}

export function Forecast({ first, second, mode }: Match) {
  const [explain, setExplain] = useState(false);
  const points = calculateMatchForecast(first.rating, second.rating);
  const label = gameModeLabel(mode);

  return (
    <section className={panel}>
      <div className={header}>
        <h2>
          <Sparkles className='text-secondary hidden size-4 min-[360px]:block' />
          Match Forecast
        </h2>
        <button
          className='hover:text-foreground flex min-h-11 items-center gap-1'
          aria-expanded={explain}
          aria-label='How the 10-Game Forecast Works'
          onClick={() => setExplain(!explain)}
        >
          10 Games <Info size={15} />
        </button>
      </div>
      {points ? (
        <>
          <div className={metrics}>
            <Metric
              value={points[0]}
              label={first.name}
              points
            />
            <span className='self-center text-center text-[11px] sm:text-xs'>
              Expected Score
              <span className='sr-only'> over 10 {label} games</span>
            </span>
            <Metric
              value={points[1]}
              label={second.name}
              points
            />
          </div>
          <div
            aria-hidden
            className='mt-3.5 flex h-2.5 gap-0.75'
          >
            {Array.from({ length: 10 }, (_, index) => {
              const width = Math.max(0, Math.min(1, points[0] - index)) * 100;

              return (
                <div
                  key={index}
                  className='bg-info flex-1 overflow-hidden rounded-xs'
                >
                  <div
                    className='bg-primary h-full'
                    style={{ width: width + '%' }}
                  />
                </div>
              );
            })}
          </div>
        </>
      ) : first.loading || second.loading ? (
        <ResultsSkeleton forecast />
      ) : (
        <p
          role='status'
          className={message}
        >
          Both players need a current {label} rating for an estimate. Try
          another format.
        </p>
      )}
      {explain && (
        <p className='mt-4 border-t pt-3 text-[13px] text-[#cdcfde]'>
          An Elo-style estimate of points over 10 {label} games using current
          ratings. A win earns 1 point and a draw earns ½. Chess.com uses
          Glicko. This estimate can’t tell you how many games either player will
          win.
        </p>
      )}
    </section>
  );
}

export default function HeadToHeadResults({
  first,
  second,
  mode,
  archive,
  period,
  setPeriod
}: Match & {
  archive: Archive;
  period: Period;
  setPeriod: (period: Period) => void;
}) {
  const { games, error } = archive;
  const periodSelect = useRef<HTMLSelectElement>(null);
  const [, label] = COMPARE_PERIODS.find(([value]) => value === period)!;
  const { counts, meetings } = headToHead(games ?? [], second.name, mode);

  return (
    <>
      <div className='grid items-start gap-3 min-[736px]:grid-cols-2 sm:gap-4'>
        <section className={panel}>
          <div className={header}>
            <h2>
              <Swords className='text-secondary hidden size-4 min-[360px]:block' />
              Head-to-Head
            </h2>
            <label className='relative'>
              <select
                ref={periodSelect}
                className='hover:text-foreground min-h-11 cursor-pointer appearance-none bg-transparent pr-5 font-medium'
                aria-label='Head-to-Head Period'
                value={period}
                onChange={e =>
                  setPeriod(COMPARE_PERIODS[e.target.selectedIndex][0])
                }
              >
                {COMPARE_PERIODS.map(([value, text]) => (
                  <option
                    key={value}
                    value={value}
                  >
                    {text}
                  </option>
                ))}
              </select>
              <ChevronDown className='pointer-events-none absolute top-1/2 right-0 size-4 -translate-y-1/2' />
            </label>
          </div>
          {error ? (
            <ArchiveError
              error={error}
              retry={archive.retry}
            />
          ) : !games ? (
            <ResultsSkeleton />
          ) : !meetings.length ? (
            <div className={message}>
              <p role='status'>
                No rated {gameModeLabel(mode)} meetings in the{' '}
                {label.toLowerCase()}.
              </p>
              {period !== '1y' && (
                <button
                  type='button'
                  className='text-primary inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 font-semibold hover:underline'
                  onClick={() => {
                    setPeriod('1y');
                    periodSelect.current?.focus({ preventScroll: true });
                  }}
                >
                  Check Last Year{' '}
                  <ArrowRight
                    aria-hidden
                    size={15}
                  />
                </button>
              )}
            </div>
          ) : (
            <>
              <div className={metrics}>
                <Metric
                  value={counts.win}
                  label={first.name + ' Wins'}
                />
                <Metric
                  value={counts.draw}
                  label={counts.draw === 1 ? 'Draw' : 'Draws'}
                />
                <Metric
                  value={counts.loss}
                  label={second.name + ' Wins'}
                />
              </div>
              <div
                aria-hidden
                className='mt-3.5 flex h-2.5 gap-0.75 overflow-hidden rounded-full'
              >
                {counts.win > 0 && (
                  <span
                    className='bg-primary'
                    style={{ flex: counts.win }}
                  />
                )}
                {counts.draw > 0 && (
                  <span
                    className='bg-[#abadc1]'
                    style={{ flex: counts.draw }}
                  />
                )}
                {counts.loss > 0 && (
                  <span
                    className='bg-info'
                    style={{ flex: counts.loss }}
                  />
                )}
              </div>
            </>
          )}
        </section>
        <Forecast
          first={first}
          second={second}
          mode={mode}
        />
      </div>
      {meetings.length > 0 && (
        <Meetings
          key={period}
          games={meetings}
        />
      )}
    </>
  );
}
