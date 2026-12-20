import type { PlayerData } from '@/types/domain';

const now = 1_700_000_000;

export function profile(username: string, rating = 1500): PlayerData {
  return {
    profile: {
      username,
      url: `https://www.chess.com/member/${username.toLowerCase()}`
    },
    stats: {
      chess_rapid: {
        last: { rating },
        record: { win: 1, loss: 0, draw: 0 }
      },
      calculatedStats: {
        bestRating: null,
        records: { wins: 1, losses: 0, draws: 0 }
      }
    },
    timestamp: now
  };
}
