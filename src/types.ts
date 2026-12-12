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

export type RecordStats = { [K in GameType]?: Pick<GameMode, 'record'> };
export type RecentPeriod = '7' | '30' | '90' | '365';
export type TimePeriod = 'all' | RecentPeriod;

export interface RatingPoint {
  time: number;
  rating: number;
}

export type RatingHistory = { [K in GameType]: RatingPoint[] };

export interface RecentPerformance {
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

export interface ArchivedGame {
  white: Player;
  black: Player;
  end_time: number;
  time_class: string;
  rules: string;
  rated: boolean;
}

export const WIN_STREAK_DAYS = 90;

export interface IWinStreak {
  current: number;
  since: number | null;
}

export type WinStreaks = { [Mode in GameType]: IWinStreak };

export interface PlayerDocument {
  username: string;
  timestamp: number;
  winStreakDays: number;
  winStreakRatedOnly: boolean;
  data: {
    profile: Profile;
    stats: StatsWithCalculated;
    winStreaks: WinStreaks;
    timestamp: number;
  };
}
