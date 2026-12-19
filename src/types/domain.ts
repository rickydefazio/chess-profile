import type { GameMode } from '@/domain/modes';

export type { GameMode };

export interface PlayerProfile {
  name?: string;
  url: string;
  username: string;
  avatar?: string;
  location?: string;
  lastOnline?: number;
  joined?: number;
  title?: string;
}

export type StatsByMode = Partial<Record<GameMode, GameModeStats>>;

export interface PlayerStats extends StatsByMode {
  calculatedStats: CalculatedStats;
  tactics?: { highest?: { rating: number; date?: number } };
  puzzleRush?: { best?: { score: number; totalAttempts?: number } };
}

export interface PlayerData {
  profile: PlayerProfile;
  stats: PlayerStats;
  timestamp: number;
}

export interface ModeRating {
  type: GameMode;
  rating: number;
}

export interface CalculatedStats {
  records: {
    wins: number;
    losses: number;
    draws: number;
  };

  bestRating: ModeRating | null;
}

export interface GameModeStats {
  last: {
    rating: number;
  };
  best?: {
    rating: number;
    date?: number;
    game?: string;
  };
  record: GameRecord;
}

export interface GameRecord {
  win: number;
  loss: number;
  draw: number;
}

export interface GamePlayer {
  rating?: number;
  username: string;
  result: string;
}

export type OverviewMode = 'all' | GameMode | 'puzzles';

export type RecordsByMode = { [K in GameMode]?: Pick<GameModeStats, 'record'> };
export type RecentPeriod = '7' | '30' | '90' | '365';
export type TimePeriod = 'all' | RecentPeriod;

export interface RatingPoint {
  time: number;
  rating: number;
}

export type RatingHistory = { [K in GameMode]: RatingPoint[] };

export interface RecentPerformance {
  // Absent for older cache entries and when the archive index was unavailable.
  hasOlderArchives?: boolean;
  winStreaks: WinStreaks;
  ratings: RatingHistory;
  timestamp: number;
  periods: { [K in RecentPeriod]: RecordsByMode };
}

export interface RatingPage {
  before: string;
  ratings?: RatingHistory;
}

export interface PlayerPerformance extends RecentPerformance {
  history: RatingPage[];
}

export interface HistoryGame {
  id: string;
  url?: string;
  timestamp: number;
  day: number;
  mode: GameMode;
  timeControl?: string;
  color: 'white' | 'black';
  white: Omit<GamePlayer, 'result'>;
  black: Omit<GamePlayer, 'result'>;
  outcome: keyof GameRecord;
  finish?: string;
  opening?: string;
  moves?: number;
}

export interface ArchivedGame {
  uuid?: string;
  url?: string;
  moves?: number;
  opening?: string;
  timeControl?: string;
  white: GamePlayer;
  black: GamePlayer;
  endTime: number;
  // Unsupported time classes still count toward archive verification.
  mode: GameMode | null;
  rules: string;
  rated: boolean;
}

export const WIN_STREAK_DAYS = 90;

export interface WinStreak {
  current: number;
  since: number | null;
}

export type WinStreaks = { [Mode in GameMode]: WinStreak };
