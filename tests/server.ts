import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next';
import { afterEach, beforeEach, vi } from 'vitest';

// Each module captures these process-wide objects when it is imported.
// Import stateful services and routes after the reset to simulate a cold server.
export function resetServer() {
  vi.resetModules();
  vi.stubGlobal('chessArchives', undefined);
  vi.stubGlobal('chessLimits', undefined);
  vi.stubGlobal('chessPool', undefined);
}

beforeEach(() => {
  resetServer();
  vi.resetAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

export function mockFetch(respond: (url: string) => Promise<Response>) {
  const fetch = vi.fn(respond);
  vi.stubGlobal('fetch', fetch);

  return fetch;
}

export type Query = NextApiRequest['query'];

export async function requestApi<T = unknown>(
  handler: NextApiHandler,
  query: Query = { username: 'Example' },
  {
    method = 'GET',
    remoteAddress = '192.0.2.1',
    headers = {}
  }: {
    method?: string;
    remoteAddress?: string;
    headers?: NextApiRequest['headers'];
  } = {}
) {
  const req = { method, query, headers, socket: { remoteAddress } };
  const responseHeaders: Record<string, string | number> = {};
  let body: T | undefined;
  const res = {
    statusCode: 200,
    status(code: number) {
      this.statusCode = code;

      return this;
    },
    json(value: T) {
      body = value;
    },
    setHeader(name: string, value: string | number) {
      responseHeaders[name] = value;
    }
  };
  await handler(req as NextApiRequest, res as NextApiResponse);

  if (body === undefined) throw new Error('API handler did not send JSON');

  return { statusCode: res.statusCode, headers: responseHeaders, body };
}
