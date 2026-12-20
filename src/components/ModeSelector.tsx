import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { OverviewMode } from '@/types/domain';
import { GAME_MODES, gameModeLabel } from '@/domain/modes';
import { cn } from 'cn';
import { Clock, Gauge, LayoutGrid, Puzzle, Zap } from 'lucide-react';

const SELECTOR_MODES = ['all', ...GAME_MODES] as const;
export const modeIcons = {
  all: LayoutGrid,
  chess_rapid: Clock,
  chess_blitz: Zap,
  chess_bullet: Gauge
};

type Mode = (typeof SELECTOR_MODES)[number];
export type { OverviewMode };

type ModeSelectorProps<T extends OverviewMode> = {
  'aria-label': string;
  value: T;
  onValueChange: (mode: T) => void;
  compact?: boolean;
  hideAll?: boolean;
};

export default function ModeSelector(
  props:
    | (ModeSelectorProps<Mode> & { includePuzzles?: false })
    | (ModeSelectorProps<OverviewMode> & { includePuzzles: true })
) {
  const tray = 'rounded-xl border bg-navigation/25 p-1';
  const item = cn(
    'flex-1 rounded-lg text-foreground/80 data-[state=on]:bg-primary/15 data-[state=on]:text-primary',
    props.compact
      ? 'h-8.5 gap-1.5 px-1 md:flex-none md:px-2 lg:px-3'
      : 'h-10 gap-1 px-1 sm:flex-none sm:gap-2 sm:px-3',
    props.includePuzzles && 'max-sm:flex-auto sm:max-md:px-1.5'
  );
  const icon = props.compact
    ? 'size-4 max-[540px]:hidden'
    : props.includePuzzles
      ? 'size-4 max-[480px]:hidden'
      : 'size-4 max-[380px]:hidden';
  const games = SELECTOR_MODES.map(mode => {
    if (props.hideAll && mode === 'all') return null;

    const Icon = modeIcons[mode];

    return (
      <ToggleGroupItem
        key={mode}
        value={mode}
        className={item}
      >
        <Icon className={icon} />
        {mode === 'all' ? 'All' : gameModeLabel(mode)}
      </ToggleGroupItem>
    );
  });

  return (
    <ToggleGroup
      type='single'
      aria-label={props['aria-label']}
      spacing={1}
      className={cn(
        'w-full',
        props.compact ? 'md:w-auto' : 'sm:w-auto',
        props.includePuzzles ? 'gap-2' : tray
      )}
      value={props.value}
      onValueChange={value => {
        if (props.includePuzzles && value === 'puzzles') {
          props.onValueChange(value);

          return;
        }

        const mode = SELECTOR_MODES.find(mode => mode === value);

        if (mode) props.onValueChange(mode);
      }}
    >
      {props.includePuzzles ? (
        <>
          <div className={cn(tray, 'flex flex-1 gap-1')}>{games}</div>
          <div className={cn(tray, 'flex')}>
            <ToggleGroupItem
              value='puzzles'
              className={item}
            >
              <Puzzle className={icon} />
              Puzzles
            </ToggleGroupItem>
          </div>
        </>
      ) : (
        games
      )}
    </ToggleGroup>
  );
}
