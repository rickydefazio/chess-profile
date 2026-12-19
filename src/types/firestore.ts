import type { ProfileResponse } from './api';
import type { RecentPerformance } from './domain';

export interface CachedPlayerProfile {
  username: string;
  timestamp: number;
  data: ProfileResponse;
}

export interface PerformanceDocument extends RecentPerformance {
  archiveVersion: string;
}
