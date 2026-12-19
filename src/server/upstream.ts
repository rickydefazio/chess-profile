export class UpstreamError extends Error {
  constructor(
    readonly code: 'PLAYER_NOT_FOUND' | 'RATE_LIMITED' | 'UPSTREAM_TIMEOUT',
    message: string
  ) {
    super(message);
  }
}

export function checkUpstreamStatus(response: Response) {
  if (response.status === 429)
    throw new UpstreamError('RATE_LIMITED', 'Rate limited: 429');
  if (response.status === 504)
    throw new UpstreamError('UPSTREAM_TIMEOUT', 'Gateway timeout: 504');
}
