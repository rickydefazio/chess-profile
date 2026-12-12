import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { GAME_TYPES } from '@/utils/isGameType';
import formatGameTypes from '@/utils/formatGameTypes';
import { Clock, Gauge, LayoutGrid, Zap } from 'lucide-react';

const GAME_MODES = ['all', ...GAME_TYPES] as const;
export const modeIcons = {
  all: LayoutGrid,
  chess_rapid: Clock,
  chess_blitz: Zap,
  chess_bullet: Gauge
};

type Mode = (typeof GAME_MODES)[number];
export default function ModeSelector(props: {
  'aria-label': string;
  value: Mode;
  onValueChange: (mode: Mode) => void;
  compact?: boolean;
  hideAll?: boolean;
}) {
  return (
    <ToggleGroup
      type='single'
      aria-label={props['aria-label']}
      spacing={1}
      className={`w-full rounded-xl border bg-navigation/25 p-1 ${props.compact ? 'md:w-auto' : 'sm:w-auto'}`}
      value={props.value}
      onValueChange={value => {
        const mode = GAME_MODES.find(mode => mode === value);
        if (mode) props.onValueChange(mode);
      }}
    >
      {GAME_MODES.map(mode => {
        if (props.hideAll && mode === 'all') return null;
        const Icon = modeIcons[mode];
        return (
          <ToggleGroupItem
            key={mode}
            value={mode}
            className={`flex-1 rounded-lg text-foreground/80 data-[state=on]:bg-primary/15 data-[state=on]:text-primary ${props.compact ? 'h-8.5 gap-1.5 px-1 md:flex-none md:px-2 lg:px-3' : 'h-10 gap-1 px-1 sm:flex-none sm:gap-2 sm:px-3'}`}
          >
            <Icon
              className={
                props.compact
                  ? 'size-4 max-[540px]:hidden'
                  : 'size-4 max-[380px]:hidden'
              }
            />
            {mode === 'all' ? 'All' : formatGameTypes(mode)}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}
