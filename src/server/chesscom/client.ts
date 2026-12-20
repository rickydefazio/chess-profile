import fetchWithRetry from '@/server/chesscom/fetchWithRetry';
import { checkUpstreamStatus, UpstreamError } from '@/server/upstream';
import { countAttempt, lookupDeadline } from '@/server/requestLimits';

export function playerUrl(name: string) {
  return (
    'https://api.chess.com/pub/player/' + encodeURIComponent(name.toLowerCase())
  );
}

export function monthUrl(username: string, month: string) {
  return playerUrl(username) + '/games/' + month.replace('-', '/');
}

const MAX_ACTIVE = 2;
const MAX_WAITING = 32;
type Pool = { active: number; waiting: Set<() => void> };
const server = globalThis as typeof globalThis & { chessPool?: Pool };
const pool: Pool = (server.chessPool ??= { active: 0, waiting: new Set() });

function waitForSlot(signal: AbortSignal) {
  if (pool.waiting.size >= MAX_WAITING)
    throw new UpstreamError('RATE_LIMITED', 'Request queue full');

  return new Promise<void>((resolve, reject) => {
    function abort() {
      pool.waiting.delete(start);
      reject(signal.reason);
    }

    function start() {
      signal.removeEventListener('abort', abort);
      pool.waiting.delete(start);
      resolve();
    }

    pool.waiting.add(start);
    signal.addEventListener('abort', abort, { once: true });
  });
}

// The slot covers retries and body consumption. Release before starting any
// dependent request (e.g. checking the archive index after a 404).
export async function requestChess<T>(
  url: string,
  read: (response: Response) => Promise<T>,
  recovery?: AbortSignal
) {
  const deadlines = [AbortSignal.timeout(7_000)];
  const lookup = lookupDeadline();

  if (lookup) deadlines.push(lookup);

  if (recovery) deadlines.push(recovery);

  const signal = AbortSignal.any(deadlines);
  signal.throwIfAborted();

  if (pool.active < MAX_ACTIVE) pool.active++;
  else await waitForSlot(signal);

  let response: Response | undefined;

  try {
    response = await fetchWithRetry(url, 2, 500, { signal }, countAttempt);
    checkUpstreamStatus(response);

    return await read(response);
  } finally {
    if (response?.body && !response.bodyUsed)
      void response.body.cancel().catch(() => {});

    const next = pool.waiting.values().next().value;

    if (next) next();
    else pool.active--;
  }
}
