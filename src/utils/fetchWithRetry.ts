import { setTimeout as sleep } from 'node:timers/promises';

// Network errors and rate limits share the same retry budget and deadline.
export default async function fetchWithRetry(
  url: string,
  retries = 3,
  delay = 1000,
  init?: RequestInit
): Promise<Response> {
  const signal = init?.signal ?? undefined;
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    try {
      const response = await fetch(url, init);
      if (response.status !== 429 || attempt >= retries) return response;
    } catch (error) {
      if (signal?.aborted || attempt >= retries) throw error;
    }
    await sleep(delay * 2 ** attempt, undefined, { signal });
  }
}
