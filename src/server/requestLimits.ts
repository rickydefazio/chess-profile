import { AsyncLocalStorage } from 'node:async_hooks';
import { isIP } from 'node:net';
import type { NextApiHandler, NextApiRequest } from 'next';
import { sendError } from './api';
import { UpstreamError } from './upstream';

const WINDOW_MS = 60_000;
const MAX_CLIENTS = 4096;
const MAX_REQUESTS = 60;
const MAX_ATTEMPTS = 360;
// Allow a full year plus a 50-opponent recovery, but bound repeated recoveries.
const MAX_LOOKUP_ATTEMPTS = 80;

type ClientWindow = { expires: number; requests: number; attempts: number };
type Lookup = { attempts: number; window: ClientWindow; deadline: AbortSignal };

// Next can bundle each Pages API route separately within the same process.
const server = globalThis as typeof globalThis & {
  chessLimits?: {
    clients: Map<string, ClientWindow>;
    lookup: AsyncLocalStorage<Lookup>;
  };
};
const { clients, lookup } = (server.chessLimits ??= {
  clients: new Map<string, ClientWindow>(),
  lookup: new AsyncLocalStorage<Lookup>()
});

function clientAddress(req: NextApiRequest) {
  const forwarded = req.headers?.['x-vercel-forwarded-for'];

  if (
    process.env.VERCEL === '1' &&
    typeof forwarded === 'string' &&
    isIP(forwarded)
  )
    return forwarded;

  return req.socket?.remoteAddress ?? 'unknown';
}

function clientWindow(address: string, now: number) {
  // Fixed windows are inserted in expiration order.
  for (const [key, entry] of clients) {
    if (entry.expires > now) break;

    clients.delete(key);
  }

  let entry = clients.get(address);

  if (!entry && clients.size < MAX_CLIENTS) {
    entry = { expires: now + WINDOW_MS, requests: 0, attempts: 0 };
    clients.set(address, entry);
  }

  return entry;
}

export function lookupDeadline() {
  return lookup.getStore()?.deadline;
}

// Charge the owner of shared work only when a fetch actually starts.
export function countAttempt() {
  const current = lookup.getStore();

  if (!current) return;

  if (
    current.attempts >= MAX_LOOKUP_ATTEMPTS ||
    current.window.attempts >= MAX_ATTEMPTS
  )
    throw new UpstreamError('RATE_LIMITED', 'Request budget exhausted');

  current.attempts++;
  current.window.attempts++;
}

export function withRequestLimits(
  route: 'profile' | 'history' | 'performance',
  handler: NextApiHandler
): NextApiHandler {
  return async (req, res) => {
    const start = Date.now();
    const window = clientWindow(clientAddress(req), start);

    if (
      !window ||
      window.requests >= MAX_REQUESTS ||
      window.attempts >= MAX_ATTEMPTS
    ) {
      const wait = window ? Math.ceil((window.expires - start) / 1000) : 60;

      return sendError(res, 'RATE_LIMITED', wait);
    }

    window.requests++;
    // Leave room for cold starts, cache writes and sending the response.
    const timeout =
      route === 'profile'
        ? 7_000
        : route === 'performance' && req.query.recover !== '1'
          ? 18_000
          : 52_000;
    const current = {
      window,
      attempts: 0,
      deadline: AbortSignal.timeout(timeout)
    };

    try {
      await lookup.run(current, () => handler(req, res));
    } finally {
      const durationMs = Date.now() - start;

      if (
        current.attempts >= 12 ||
        durationMs >= 5000 ||
        res.statusCode === 429
      )
        console.info('Chess.com lookup', {
          route,
          attempts: current.attempts,
          durationMs,
          status: res.statusCode
        });
    }
  };
}
