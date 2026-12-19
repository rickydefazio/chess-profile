import type { GameRecord } from '@/types/domain';

export function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

// Epoch seconds must be representable by Date before UTC conversion.
export function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 8.64e12;
}

export function optionalNumber(value: unknown) {
  return value === undefined || Number.isFinite(value);
}

export function optionalString(value: unknown) {
  return value === undefined || typeof value === 'string';
}

export function validRecord(value: unknown): value is GameRecord {
  return (
    isObject(value) &&
    isCount(value.win) &&
    isCount(value.loss) &&
    isCount(value.draw)
  );
}

export function isLiveGameUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^https:\/\/(www\.)?chess\.com\/game\/live\/\d+$/.test(value)
  );
}

export function validPlayer(
  value: unknown
): value is { username: string; rating?: number } {
  return (
    isObject(value) &&
    typeof value.username === 'string' &&
    !!value.username.trim() &&
    optionalNumber(value.rating)
  );
}
