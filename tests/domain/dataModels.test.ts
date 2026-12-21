// @vitest-environment node
import { assert, expect, test, vi } from 'vitest';
import * as modes from '@/domain/modes';
import calculateRecentPerformance from '@/domain/performance';
import { getHighestPeakRating } from '@/domain/statistics';
import { overviewSelection, overviewUrl } from '@/features/overview/routing';
import { historyQuery, historySelection } from '@/features/history/routing';
import { parseCompareSelection } from '@/features/compare/routing';
import { compareUrl } from '@/lib/compareUrl';
import { fetchProfile, fetchArchive } from '@/lib/api/playerRequests';
import { parseOverviewPerformance } from '@/lib/api/performanceData';
import { cachePlayer, getPlayer } from '@/server/cache/profiles';
import { compactGame } from '@/server/chesscom/gameDetails';
import upstream from '@/server/chesscom/fetchWithRetry';
import { archiveGames } from '@/server/services/history';
import type { CachedPlayerProfile } from '@/types/firestore';
import { mockFetch, requestApi } from '../helpers/server';

vi.mock('@/server/cache/profiles', () => ({
  getPlayer: vi.fn(),
  cachePlayer: vi.fn()
}));
vi.mock('@/server/chesscom/fetchWithRetry', () => ({ default: vi.fn() }));

const formats = [
  ['chess_rapid', 'rapid', 'Rapid'],
  ['chess_blitz', 'blitz', 'Blitz'],
  ['chess_bullet', 'bullet', 'Bullet']
] as const;

const game = {
  white: { username: 'Example', result: 'win', rating: 1350 },
  black: { username: 'Other', result: 'resigned' },
  end_time: 1700000000,
  time_class: 'rapid',
  time_control: '600',
  pgn: '[Opening "Test Opening"]\n1. e4 e5',
  rules: 'chess',
  rated: true
};

test('each format has the same label, ID and slug across routes and archives', () => {
  const query = (url: string) =>
    Object.fromEntries(new URL(url, 'https://example.org').searchParams);
  expect(modes.GAME_MODES).toStrictEqual(formats.map(([mode]) => mode));

  for (const [mode, slug, label] of formats) {
    expect(modes.isGameMode(mode)).toBe(true);
    expect(modes.gameModeLabel(mode)).toBe(label);
    expect(modes.gameModeSlug(mode)).toBe(slug);
    expect(modes.parseGameMode(slug)).toBe(mode);
    expect(compactGame({ ...game, time_class: slug }).mode).toBe(mode);
    const overview = query(overviewUrl('Example', mode));
    const history = historyQuery({}, '2025-04', mode);
    const compare = query(compareUrl('Example', 'Other', mode));

    for (const link of [overview, history, compare])
      expect(link.mode).toBe(slug);

    expect(overviewSelection(overview).mode).toBe(mode);
    expect(historySelection(history, '2026-01').mode).toBe(mode);
    expect(parseCompareSelection(compare).mode).toBe(mode);
  }
});

test('unsupported formats and inherited names cannot become game modes', () => {
  for (const value of [
    null,
    ['rapid'],
    'all',
    'puzzles',
    'daily',
    'chess_daily',
    'constructor',
    '__proto__'
  ]) {
    expect(modes.isGameMode(value)).toBe(false);
    expect(modes.parseGameMode(value)).toBe(undefined);
  }

  expect(overviewSelection({ mode: 'puzzles' }).mode).toBe('puzzles');
  expect(historySelection({ mode: 'puzzles' }, '2026-01').mode).toBe('all');
  expect(parseCompareSelection({ mode: 'puzzles' }).mode).toBe('chess_rapid');
});

const profile = {
  username: 'Example',
  url: 'https://www.chess.com/member/example',
  last_online: 1700000000
};
const format = (current: number, peak: number) => ({
  last: { rating: current },
  best: { rating: peak },
  record: { win: 4, loss: 1, draw: 2 }
});
const stats = {
  chess_rapid: format(1500, 1600),
  chess_blitz: format(1500, 1700),
  chess_bullet: format(1450, 1800),
  puzzle_rush: { best: { score: 0, total_attempts: 1 } },
  tactics: { highest: { rating: 1820 } }
};

test('profile API and Firestore retain their format while the client maps player and puzzle data', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: 1700000000000 });
  const { default: handler } = await import('@/pages/api/profile');
  let stored!: CachedPlayerProfile;
  vi.mocked(getPlayer).mockImplementation(async () => stored);
  vi.mocked(cachePlayer).mockImplementation(async document => {
    stored = document;
  });
  vi.mocked(upstream).mockImplementation(async url =>
    Response.json(url.endsWith('/stats') ? stats : profile)
  );
  mockFetch(async () => {
    const res = await requestApi(handler, { username: 'example' });
    expect(res.statusCode).toBe(200);
    expect(res.body).toStrictEqual(stored.data);

    return Response.json(res.body);
  });
  const player = await fetchProfile('example');
  expect(await fetchProfile('example')).toStrictEqual(player);
  expect(upstream).toHaveBeenCalledTimes(2);
  expect(stored.data.profile.last_online).toBe(profile.last_online);
  expect(stored.data.stats.puzzle_rush).toStrictEqual(stats.puzzle_rush);
  expect(player.profile.lastOnline).toBe(profile.last_online);
  expect('last_online' in player.profile).toBe(false);
  expect('puzzle_rush' in player.stats).toBe(false);
  expect(player.stats.puzzleRush?.best).toStrictEqual({
    score: 0,
    totalAttempts: 1
  });
  expect(player.stats.tactics).toStrictEqual(stats.tactics);
  expect(player.stats.calculatedStats.records).toStrictEqual({
    wins: 12,
    losses: 3,
    draws: 6
  });
  expect(player.stats.calculatedStats.bestRating).toStrictEqual({
    type: 'chess_rapid',
    rating: 1500
  });
  expect(getHighestPeakRating(player.stats)?.type).toBe('chess_bullet');

  stored.data.stats.calculatedStats.records.wins = -1;
  expect(await fetchProfile('example')).toStrictEqual(player);
  expect(upstream).toHaveBeenCalledTimes(4);
});

test('malformed optional fields fail before a profile is cached or rendered', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { default: handler } = await import('@/pages/api/profile');
  vi.mocked(getPlayer).mockResolvedValue(null);
  vi.mocked(cachePlayer).mockResolvedValue(undefined);

  for (const [identity, statistics] of [
    [{ ...profile, last_online: 'yesterday' }, stats],
    [{ ...profile, location: {} }, stats],
    [
      profile,
      { chess_rapid: { ...format(1000, 1500), best: { rating: '1500' } } }
    ],
    [profile, { tactics: { highest: [] } }],
    [profile, { puzzle_rush: { best: { score: 10, total_attempts: -1 } } }]
  ]) {
    vi.mocked(upstream).mockImplementation(async url =>
      Response.json(url.endsWith('/stats') ? statistics : identity)
    );
    const res = await requestApi(handler, { username: 'example' });
    expect(res.statusCode).toBe(502);
    expect(res.headers['Cache-Control']).toBe('no-store');
  }

  expect(cachePlayer).not.toHaveBeenCalled();
  mockFetch(async () => Response.json({ profile, stats }));
  await expect(fetchProfile('example')).rejects.toThrow(
    /Invalid profile response/
  );
});

test('a malformed game rejects the whole month and a retry can cache the verified result', async () => {
  const { default: month } = await import('@/server/chesscom/archives');
  vi.mocked(upstream)
    .mockResolvedValueOnce(
      Response.json({ games: [game, { ...game, pgn: 42 }] })
    )
    .mockResolvedValueOnce(Response.json({ games: [game] }));
  const load = () => month('example', '2023-11', { recoverMissing: false });
  await expect(load()).rejects.toThrow(/Invalid game archive/);
  const entry = await load();
  assert(entry);
  const [saved] = entry.games;
  expect(saved.endTime).toBe(game.end_time);
  expect(saved.timeControl).toBe(game.time_control);
  expect(saved.opening).toBe('Test Opening');
  expect(saved.moves).toBe(1);

  for (const field of ['end_time', 'time_control', 'time_class', 'pgn'])
    expect(field in saved).toBe(false);

  expect((await load())?.games[0].mode).toBe(saved.mode);
  expect(upstream).toHaveBeenCalledTimes(2);
});

test('browser clients reject invalid nested game and performance data', async () => {
  const [row] = archiveGames(
    [compactGame(game)],
    'example',
    '2023-11',
    game.end_time
  );
  mockFetch(async () =>
    Response.json({ games: [row, { ...row, mode: 'chess_daily' }] })
  );
  await expect(
    fetchArchive('archive', new AbortController().signal)
  ).rejects.toThrow(/Invalid game history/);

  const summary = calculateRecentPerformance([], 'example', game.end_time);
  expect(parseOverviewPerformance(summary).saved).toStrictEqual([]);

  for (const fields of [
    { hasOlderArchives: 'false' },
    { saved: [null] },
    { saved: [{ before: '2023-11', ratings: {} }] },
    { saved: [{ before: '2023-15', ratings: summary.ratings }] },
    { winStreaks: {} }
  ])
    expect(() => parseOverviewPerformance({ ...summary, ...fields })).toThrow();
});
