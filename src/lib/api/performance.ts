import { ARCHIVE_VERSION, PERFORMANCE_VERSION } from './archivePolicy';

export async function fetchPerformance(
  username: string,
  before: string | undefined,
  signal: AbortSignal
): Promise<unknown> {
  const query = new URLSearchParams({ username });

  if (before) query.set('before', before);
  else query.set('saved', '1');

  query.set('v', before ? ARCHIVE_VERSION : PERFORMANCE_VERSION);
  let response = await fetch(`/api/performance?${query}`, { signal });

  // Retry transient failures once in a separate invocation. Only this
  // second pass may verify missing games against opponent archives.
  if (!signal.aborted && [502, 503, 504].includes(response.status)) {
    query.set('recover', '1');
    response = await fetch(`/api/performance?${query}`, { signal });
  }

  if (!response.ok) throw new Error('Unable to load game history');

  return response.json();
}
