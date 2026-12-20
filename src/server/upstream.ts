export class UpstreamError extends Error {
  constructor(
    readonly code: 'PLAYER_NOT_FOUND' | 'RATE_LIMITED' | 'UPSTREAM_TIMEOUT',
    message: string,
    readonly retryAfter?: number
  ) {
    super(message);
  }
}

export function checkUpstreamStatus(response: Response) {
  if (response.status === 429) {
    const header = response.headers?.get('Retry-After');
    const seconds =
      header && /^\d+$/.test(header)
        ? Number(header)
        : Math.ceil((Date.parse(header ?? '') - Date.now()) / 1000);

    throw new UpstreamError(
      'RATE_LIMITED',
      'Rate limited: 429',
      Number.isSafeInteger(seconds) && seconds > 0 ? seconds : undefined
    );
  }

  if (response.status === 504)
    throw new UpstreamError('UPSTREAM_TIMEOUT', 'Gateway timeout: 504');
}
