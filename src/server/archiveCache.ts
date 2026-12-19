import { ARCHIVE_CACHE_LIMIT, type ArchivedGame } from '@/types';
import { compactGame } from '@/utils/gameDetails';

const MAX_BYTES = 12 * 1024 * 1024;
type Month = { games: ArchivedGame[]; expires: number };
type Cache = {
  pending: Map<string, Promise<Month | null>>;
  entries: Map<string, { data: Buffer; expires: number }>;
  bytes: number;
};

const server = globalThis as typeof globalThis & { chessArchives?: Cache };
const cache: Cache = (server.chessArchives ??= {
  pending: new Map(),
  entries: new Map(),
  bytes: 0
});

function remove(key: string) {
  const entry = cache.entries.get(key);
  if (entry) {
    cache.bytes -= entry.data.length;
    cache.entries.delete(key);
  }
}

export async function cachedMonth(
  key: string,
  month: string,
  load: () => Promise<ArchivedGame[] | null>
): Promise<Month | null> {
  const hit = cache.entries.get(key);
  if (hit && hit.expires > Date.now())
    return { games: JSON.parse(hit.data.toString()), expires: hit.expires };
  if (hit) remove(key);

  const pending = cache.pending.get(key);
  if (pending) return pending;

  // A request crossing midnight on the last day may still be incomplete.
  const current = new Date().toISOString().slice(0, 7);
  const work = load()
    .then(raw => {
      if (!raw) return null;
      const games = raw.map(compactGame);
      const expires = Date.now() + (month === current ? 300_000 : 86_400_000);

      // Own the bytes so even a substring in an opening can't retain a whole PGN.
      const data = Buffer.from(JSON.stringify(games));
      if (data.length <= MAX_BYTES) {
        while (
          cache.entries.size >= ARCHIVE_CACHE_LIMIT ||
          cache.bytes + data.length > MAX_BYTES
        )
          remove(cache.entries.keys().next().value!);
        cache.entries.set(key, { data, expires });
        cache.bytes += data.length;
      }
      return { games, expires };
    })
    .finally(() => cache.pending.delete(key));
  cache.pending.set(key, work);
  return work;
}
