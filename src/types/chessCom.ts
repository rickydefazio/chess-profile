import type { GamePlayer, StatsByMode } from './domain';

// Only the Chess.com fields the app reads are required to match these shapes.
export interface ChessProfile {
  username: string;
  url: string;
  name?: string;
  avatar?: string;
  location?: string;
  last_online?: number;
  joined?: number;
  title?: string;
}

export interface ChessStats extends StatsByMode {
  tactics?: { highest?: { rating: number; date?: number } };
  puzzle_rush?: { best?: { score: number; total_attempts?: number } };
}

export interface ChessComGame {
  uuid?: string;
  url?: string;
  pgn?: string;
  moves?: number;
  eco?: string;
  opening?: string;
  time_control?: string;
  white: GamePlayer;
  black: GamePlayer;
  end_time: number;
  time_class: string;
  rules: string;
  rated: boolean;
}
