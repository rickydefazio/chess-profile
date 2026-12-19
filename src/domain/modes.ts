// Order controls the selector and breaks rating ties.
const modes = {
  chess_rapid: { label: 'Rapid', slug: 'rapid' },
  chess_blitz: { label: 'Blitz', slug: 'blitz' },
  chess_bullet: { label: 'Bullet', slug: 'bullet' }
} as const;

export type GameMode = keyof typeof modes;
export const GAME_MODES: readonly GameMode[] = Object.keys(modes) as GameMode[];

export function isGameMode(value: unknown): value is GameMode {
  return typeof value === 'string' && Object.hasOwn(modes, value);
}

export function parseGameMode(slug: unknown) {
  return GAME_MODES.find(mode => modes[mode].slug === slug);
}

export function gameModeSlug(mode: GameMode) {
  return modes[mode].slug;
}

export function gameModeLabel(mode: GameMode) {
  return modes[mode].label;
}

export function createModeMap<T>(create: () => T): Record<GameMode, T> {
  return Object.fromEntries(GAME_MODES.map(mode => [mode, create()])) as Record<
    GameMode,
    T
  >;
}
