export interface Profile {
  name: string;
  url: string;
  username: string;
  avatar?: string;
  location?: string;
  last_online?: number;
  joined?: number;
  title?: string;
}

export interface Stats {
  chess_rapid?: GameMode;
  chess_blitz?: GameMode;
  chess_bullet?: GameMode;
}

export interface StatsWithCalculated extends Stats {
  calculatedStats: CalculatedStats;
  tactics?: { highest?: { rating: number; date?: number } };
  puzzle_rush?: { best?: { score: number; total_attempts?: number } };
}

export interface BestRating {
  type: GameType;
  rating: number;
}

export interface CalculatedStats {
  records: {
    wins: number;
    losses: number;
    draws: number;
  };

  bestRating: BestRating | null;
}

export interface GameMode {
  last: {
    rating: number;
  };
  best?: {
    rating: number;
    date?: number;
    game?: string;
  };
  record: Record;
}

interface Record {
  win: number;
  loss: number;
  draw: number;
}

interface Player {
  rating?: number;
  username: string;
  result: string;
}

export type GameType = keyof Stats;
export type OverviewMode = 'all' | GameType | 'puzzles';

export type RecordStats = { [K in GameType]?: Pick<GameMode, 'record'> };
export type RecentPeriod = '7' | '30' | '90' | '365';
export type TimePeriod = 'all' | RecentPeriod;

export interface RatingPoint {
  time: number;
  rating: number;
}

export type RatingHistory = { [K in GameType]: RatingPoint[] };

export interface RecentPerformance {
  // Absent for older cache entries and when the archive index was unavailable.
  hasOlderArchives?: boolean;
  winStreaks: WinStreaks;
  ratings: RatingHistory;
  timestamp: number;
  periods: { [K in RecentPeriod]: RecordStats };
}

export interface RatingPage {
  before: string;
  ratings?: RatingHistory;
}

export interface PlayerPerformance extends RecentPerformance {
  history: RatingPage[];
}

export interface OverviewPerformance extends RecentPerformance {
  saved: RatingPage[];
}

export interface HistoryGame {
  id: string;
  url?: string;
  timestamp: number;
  day: number;
  mode: GameType;
  timeControl?: string;
  color: 'white' | 'black';
  white: Omit<Player, 'result'>;
  black: Omit<Player, 'result'>;
  outcome: keyof Record;
  finish?: string;
  opening?: string;
  moves?: number;
}

export const ARCHIVE_CACHE_LIMIT = 32;
export type HistoryResponse = { games: HistoryGame[] } | { error: string };

export interface ArchivedGame {
  uuid?: string;
  url?: string;
  pgn?: string;
  moves?: number;
  eco?: string;
  opening?: string;
  time_control?: string;
  white: Player;
  black: Player;
  end_time: number;
  time_class: string;
  rules: string;
  rated: boolean;
}

// Older browser and Firestore entries may contain months skipped on a 404.
export const ARCHIVE_VERSION = '2';
// Only the recent browser response changed. Keep verified historical pages.
export const PERFORMANCE_VERSION = '3';
export const WIN_STREAK_DAYS = 90;

export interface IWinStreak {
  current: number;
  since: number | null;
}

export type WinStreaks = { [Mode in GameType]: IWinStreak };

export interface PlayerDocument {
  username: string;
  timestamp: number;
  data: {
    profile: Profile;
    stats: StatsWithCalculated;
    timestamp: number;
  };
}
