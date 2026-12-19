import type { ChessProfile, ChessStats } from './chessCom';
import type {
  CalculatedStats,
  HistoryGame,
  PlayerPerformance,
  RatingHistory,
  RatingPage,
  RecentPerformance
} from './domain';

// Keep the existing wire format for shared profiles and cached documents.
export interface ProfileResponse {
  profile: ChessProfile;
  stats: ChessStats & { calculatedStats: CalculatedStats };
  timestamp: number;
}

export interface OverviewPerformance extends RecentPerformance {
  saved: RatingPage[];
}

export type PerformanceResponse =
  | RecentPerformance
  | OverviewPerformance
  | PlayerPerformance
  | RatingHistory;

export type HistoryResponse = { games: HistoryGame[] };
export type HistoryResult = HistoryResponse | { error: string };
