import type { NextApiRequest, NextApiResponse } from 'next';
import normalizeUsername from '@/utils/normalizeUsername';
import { ARCHIVE_MONTH } from '@/utils/getRatingPages';

const errors = {
  METHOD_NOT_ALLOWED: [405, 'Method not allowed'],
  INVALID_USERNAME: [400, 'Invalid Chess.com username.'],
  INVALID_MONTH: [400, 'Invalid archive month.'],
  PLAYER_NOT_FOUND: [
    404,
    'Player not found. Check the username and try again.'
  ],
  RATE_LIMITED: [429, 'Too many requests. Please try again later.'],
  UPSTREAM_ERROR: [502, 'Chess.com data is unavailable. Please try again.'],
  UPSTREAM_TIMEOUT: [
    504,
    'Chess.com took too long to respond. Please try again.'
  ]
} as const;

type ErrorCode = keyof typeof errors;
export type ApiError = { code: ErrorCode; message: string };

export function sendError(
  res: NextApiResponse<ApiError>,
  code: ErrorCode,
  retryAfter = 60
) {
  const [status, message] = errors[code];
  res.setHeader('Cache-Control', 'no-store');
  if (status === 429) res.setHeader('Retry-After', retryAfter);
  if (status === 405) res.setHeader('Allow', 'GET');
  res.status(status).json({ code, message });
}

export function readUsername(
  req: NextApiRequest,
  res: NextApiResponse<ApiError>
) {
  if (req.method !== 'GET') return sendError(res, 'METHOD_NOT_ALLOWED');
  const value = req.query.username;
  const username = typeof value === 'string' ? normalizeUsername(value) : '';
  if (!/^[a-z0-9_-]{1,100}$/.test(username))
    return sendError(res, 'INVALID_USERNAME');
  return username;
}

export function isArchiveMonth(
  value: unknown,
  latest: string
): value is string {
  return (
    typeof value === 'string' && ARCHIVE_MONTH.test(value) && value <= latest
  );
}

export function sendUpstreamError(
  res: NextApiResponse<ApiError>,
  error: unknown
) {
  // A failed PGN recovery or an aborted retry delay can wrap the original error.
  for (let cause = error; cause instanceof Error; cause = cause.cause) {
    if (cause.name === 'TimeoutError')
      return sendError(res, 'UPSTREAM_TIMEOUT');
    if ('code' in cause) {
      if (
        cause.code === 'PLAYER_NOT_FOUND' ||
        cause.code === 'RATE_LIMITED' ||
        cause.code === 'UPSTREAM_TIMEOUT'
      )
        return sendError(
          res,
          cause.code,
          'retryAfter' in cause && typeof cause.retryAfter === 'number'
            ? cause.retryAfter
            : undefined
        );
    }
  }
  console.error('Chess.com request failed', error);
  sendError(res, 'UPSTREAM_ERROR');
}
