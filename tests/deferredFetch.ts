import { act } from '@testing-library/react';
import { vi } from 'vitest';

// Resolve requests in any order, even after cancellation, to exercise stale responses.
export function deferredFetch() {
  const requests: {
    url: string;
    signal?: AbortSignal;
    resolve: (response: Response) => void;
  }[] = [];

  vi.stubGlobal(
    'fetch',
    (url: string, { signal }: { signal?: AbortSignal } = {}) => {
      const { promise, resolve } = Promise.withResolvers<Response>();
      requests.push({ url, signal, resolve });

      return promise;
    }
  );

  async function reply(index: number, body: unknown, status = 200) {
    await act(async () => {
      requests[index].resolve(Response.json(body, { status }));
    });
  }

  return { requests, reply };
}
