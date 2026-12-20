import { modeIcons } from '@/components/ModeSelector';
import { Skeleton } from '@/components/ui/skeleton';
import type { ComparePlayer } from '@/features/compare/hooks/useCompareProfile';
import type { GameMode } from '@/types/domain';
import { calculatePerformance } from '@/domain/statistics';
import { validRating } from '@/domain/ratings';
import { gameModeLabel, GAME_MODES } from '@/domain/modes';

type Props = { first: ComparePlayer; second: ComparePlayer; mode: GameMode };

function lifetime({ stats }: ComparePlayer, mode: GameMode) {
  if (!stats) return;

  const { wins, losses, draws, winPercentage } = calculatePerformance({
    [mode]: stats[mode]
  });

  return {
    Wins: wins,
    Losses: losses,
    Draws: draws,
    'Win Rate': winPercentage == null ? '—' : winPercentage.toFixed(1) + '%'
  };
}

function rating({ stats }: ComparePlayer, mode: GameMode) {
  const value = stats?.[mode]?.last?.rating;

  return validRating(value) ? value : stats ? 'Unrated' : undefined;
}

function cell(player: ComparePlayer, value?: string | number) {
  return (
    <td className='first:text-primary last:text-info py-2 font-bold wrap-anywhere sm:py-2.5 sm:text-base'>
      {player.loading ? (
        <Skeleton className='mx-auto h-4 w-12' />
      ) : (
        (value?.toLocaleString('en-US') ?? '—')
      )}
    </td>
  );
}

function group(label: string) {
  return (
    <tr>
      <th
        scope='rowgroup'
        colSpan={3}
        className='bg-background rounded-lg py-1.5 text-xs font-medium text-[#cdcfde]'
      >
        {label}
      </th>
    </tr>
  );
}

export default function PlayerStats({ first, second, mode }: Props) {
  const left = lifetime(first, mode);
  const right = lifetime(second, mode);

  return (
    <section className='bg-panel rounded-2xl border px-3 py-3 sm:px-5 sm:py-4 lg:px-6'>
      <h2
        id='player-stats'
        className='mb-2.5'
      >
        Player Stats
      </h2>
      <table
        aria-labelledby='player-stats'
        aria-busy={first.loading || second.loading}
        className='w-full table-fixed border-separate border-spacing-0 text-center [&_th]:text-center'
      >
        <thead>
          <tr>
            {[first.name, 'Statistic', second.name].map((name, index) => (
              <th
                key={index}
                scope='col'
              >
                <span className='sr-only'>{name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {group('Current Ratings')}
          {GAME_MODES.map(type => {
            const Icon = modeIcons[type];

            return (
              <tr
                key={type}
                aria-current={type === mode ? 'true' : undefined}
                className='aria-[current=true]:bg-white/5 [&+tr>*]:border-t'
              >
                {cell(first, rating(first, type))}
                <th
                  scope='row'
                  className='font-normal text-[#cdcfde]'
                >
                  <span className='flex items-center justify-center gap-1.5'>
                    <Icon
                      aria-hidden
                      className='size-4'
                    />
                    {gameModeLabel(type)}
                  </span>
                </th>
                {cell(second, rating(second, type))}
              </tr>
            );
          })}
        </tbody>
        <tbody>
          {group(`Lifetime · ${gameModeLabel(mode)}`)}
          {(['Wins', 'Losses', 'Draws', 'Win Rate'] as const).map(label => (
            <tr
              key={label}
              className='[&+tr>*]:border-t'
            >
              {cell(first, left?.[label])}
              <th
                scope='row'
                className='font-normal text-[#cdcfde]'
              >
                {label}
              </th>
              {cell(second, right?.[label])}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
