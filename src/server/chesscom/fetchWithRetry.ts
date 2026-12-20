import { setTimeout as sleep } from 'node:timers/promises';

// Network errors and rate limits share the same retry budget and deadline.
export default async function fetchWithRetry(
  url: string,
  retries = 3,
  delay = 1000,
  init?: RequestInit,
  beforeAttempt?: () => void
): Promise<Response> {
  const signal = init?.signal ?? undefined;

  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    beforeAttempt?.();

    try {
      const response = await fetch(url, init);

      if (response.status !== 429 || attempt >= retries) return response;

      // Don't retry earlier than a requested cooldown.
      if (response.headers?.has('Retry-After')) return response;

      await response.body?.cancel();
    } catch (error) {
      if (signal?.aborted || attempt >= retries) throw error;
    }

    await sleep(delay * 2 ** attempt, undefined, { signal });
  }
}
