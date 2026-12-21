import { expect, test } from 'vitest';
import { formatTimeControl } from '@/components/gamePresentation';
import {
  defaults,
  selectGames,
  type Filters
} from '@/features/history/filters';
import { historyQuery, historySelection } from '@/features/history/routing';
import {
  breakdown,
  dailyStreak,
  monthlySummary,
  needsPriorMonth
} from '@/features/history/summary';
import type { GameMode, HistoryGame } from '@/types/domain';
import {
  baseGame,
  novemberRatings,
  ratedGame
} from '../../fixtures/historyGame';

test('History links keep the player and month and omit the default mode', () => {
  const query = {
    username: 'example',
    month: '2026-10',
    mode: 'rapid',
    ref: 'share'
  };
  const next = historyQuery(query, '2026-09', 'chess_blitz');
  expect(next).toStrictEqual({ ...query, month: '2026-09', mode: 'blitz' });
  expect(historySelection(next, '2026-11')).toStrictEqual({
    month: '2026-09',
    mode: 'chess_blitz'
  });
  expect(historyQuery(next, '2026-09', 'all')).toStrictEqual({
    username: 'example',
    month: '2026-09',
    ref: 'share'
  });
});

test('History validates month and mode independently before loading an archive', () => {
  const current = '2026-11';

  for (const month of [
    undefined,
    '1999-12',
    '2026-9',
    '2025-13',
    '2026-12',
    ['2026-09']
  ]) {
    expect(historySelection({ month, mode: 'Bullet' }, current)).toStrictEqual({
      month: current,
      mode: 'chess_bullet'
    });
  }

  for (const mode of [undefined, 'all', 'puzzles', ['rapid', 'blitz']]) {
    expect(historySelection({ month: '2000-01', mode }, current)).toStrictEqual(
      {
        month: '2000-01',
        mode: 'all'
      }
    );
  }
});

test('time controls keep min and sec lowercase', () => {
  expect(formatTimeControl('600')).toBe('10 min');
  expect(formatTimeControl('30')).toBe('30 sec');
  expect(formatTimeControl('90+1')).toBe('90 sec | 1');
  expect(formatTimeControl('180+2')).toBe('3 | 2');
});

test('November 30 keeps its actual rates under Wins and Full Month restores monthly totals', () => {
  const games = (['win', 'loss', 'draw', 'win', 'loss'] as const).map(
    (outcome, i) => ({
      ...baseGame,
      id: String(i),
      day: i === 4 ? 29 : 30,
      outcome
    })
  );
  const stats = (period: HistoryGame[]) =>
    breakdown(period).map(({ count, rate }) => [count, rate]);

  for (const result of ['all', 'win'] as const) {
    const { period, rows, daily } = selectGames(
      games,
      { ...defaults, day: 30, result },
      0
    );
    expect(rows.map(g => g.id)).toStrictEqual(
      result === 'win' ? ['0', '3'] : ['0', '1', '2', '3']
    );
    expect(stats(period)).toStrictEqual([
      [2, '50%'],
      [1, '25%'],
      [1, '25%']
    ]);
    expect(daily.size).toBe(2);
    expect(daily.get(30)?.length).toBe(4);
  }

  const full = selectGames(games, { ...defaults, result: 'win' }, 0);
  expect(full.total).toBe(2);
  expect(stats(full.period)).toStrictEqual([
    [2, '40%'],
    [1, '20%'],
    [2, '40%']
  ]);
  expect(selectGames(games, defaults, 0).rows).toStrictEqual(games);
});

test('player color narrows the calendar and rates before filtering results', () => {
  const white: HistoryGame = {
    ...baseGame,
    id: '2',
    color: 'white',
    outcome: 'loss',
    white: baseGame.black,
    black: baseGame.white
  };
  const games = [baseGame, white];
  expect(selectGames(games, defaults, 0).rows).toStrictEqual(games);

  for (const game of games) {
    const filters: Filters = {
      ...defaults,
      color: game.color,
      term: 'Opponent',
      day: 30
    };
    const selection = selectGames(games, filters, 0);
    expect(selection.daily.get(30)).toStrictEqual([game]);
    expect(selection.rows).toStrictEqual([game]);

    const wins = selectGames(games, { ...filters, result: 'win' }, 0);
    expect(wins.period).toStrictEqual([game]);
    expect(wins.total).toBe(game.outcome === 'win' ? 1 : 0);
  }
});

test('mode and opponent narrow the calendar before day, result and pagination', () => {
  const games: HistoryGame[] = Array.from({ length: 8 }, (_, i) => ({
    ...baseGame,
    id: String(i),
    outcome: i === 1 ? 'draw' : 'win'
  }));
  games.push(
    { ...baseGame, id: 'other mode', mode: 'chess_rapid' },
    { ...baseGame, id: 'other opponent', white: { username: 'Someone' } },
    {
      ...baseGame,
      id: 'other day',
      day: 29,
      color: 'white',
      white: baseGame.black,
      black: baseGame.white
    }
  );
  const filters: Filters = {
    ...defaults,
    mode: 'chess_blitz',
    term: '  pOnEn  ',
    day: 30,
    result: 'win'
  };
  const first = selectGames(games, filters, 0);
  expect([...first.daily.keys()]).toStrictEqual([30, 29]);
  expect(first.daily.get(29)?.[0].id).toBe('other day');
  expect(first.period.length).toBe(8);
  expect(first.total).toBe(7);
  expect(first.rows.map(g => g.id)).toStrictEqual([
    '0',
    '2',
    '3',
    '4',
    '5',
    '6'
  ]);
  const next = selectGames(games, filters, 1);
  expect(next.period).toStrictEqual(first.period);
  expect(next.total).toBe(7);
  expect(next.start).toBe(6);
  expect(next.rows.map(g => g.id)).toStrictEqual(['7']);
});

test('daily streaks prefer the longest qualifying win run over closing losses', () => {
  const streak = (...results: HistoryGame['outcome'][]) =>
    dailyStreak(results.map(outcome => ({ ...baseGame, outcome })));
  expect(streak()).toBeNull();
  expect(streak('win', 'win')).toBeNull();
  expect(streak('win', 'win', 'draw', 'win', 'win')).toBeNull();
  expect(streak('loss', 'loss', 'loss', 'win', 'win', 'win')).toStrictEqual({
    outcome: 'win',
    count: 3
  });
  expect(
    streak('win', 'win', 'win', 'loss', 'win', 'win', 'win', 'win', 'win')
  ).toStrictEqual({ outcome: 'win', count: 5 });
  expect(streak('draw', 'draw', 'draw')).toBeNull();
  expect(streak('win', 'win', 'win', 'draw', 'win')).toStrictEqual({
    outcome: 'win',
    count: 3
  });
  expect(streak('loss', 'loss', 'loss', 'loss', 'win')).toStrictEqual({
    outcome: 'loss',
    count: 4
  });
});

test('daily headers use the whole day before result filtering and pagination', () => {
  const games = (
    ['win', 'win', 'win', 'loss', 'win', 'win', 'win', 'win', 'win'] as const
  ).map((outcome, i) => ({ ...baseGame, outcome, day: i < 7 ? 30 : 29 }));
  const { daily, rows } = selectGames(games, { ...defaults, result: 'win' }, 1);
  expect(rows.length).toBe(2);
  expect(dailyStreak(daily.get(30)!)).toStrictEqual({
    outcome: 'win',
    count: 3
  });
  expect(dailyStreak(daily.get(29)!)).toBeNull();
});

test('a month compares its last rating with the rating held at the end of the previous month', () => {
  const byMode = (summary: ReturnType<typeof monthlySummary>, mode: GameMode) =>
    summary.ratings.find(rating => rating.mode === mode);
  // Newest first. Day endings are +5, +9, -10, -3, and -8 from October's 1279,
  // so the month is 1272 - 1279 = -7. The oldest rating inside November is 1284.
  const november = [
    ...novemberRatings,
    { ...ratedGame(1, 1284), black: { username: 'Example' } }
  ];
  const october = [ratedGame(31, 1279), ratedGame(31, 900, 'chess_blitz')];
  expect(
    byMode(
      monthlySummary(november, { games: october, pending: false }),
      'chess_rapid'
    )
  ).toStrictEqual({
    mode: 'chess_rapid',
    change: -7,
    pending: false
  });
  expect(needsPriorMonth(november, null)).toBe(true);
  expect(needsPriorMonth([], null)).toBe(false);
  expect(
    byMode(
      monthlySummary([ratedGame(3, 1284)], {
        games: october,
        pending: false
      }),
      'chess_rapid'
    )
  ).toStrictEqual({ mode: 'chess_rapid', change: 5, pending: false });
  expect(
    byMode(
      monthlySummary(
        [
          ratedGame(3, 1500, 'chess_bullet'),
          ratedGame(3, 1500, 'chess_bullet')
        ],
        {
          games: [ratedGame(28, 1500, 'chess_bullet')],
          pending: false
        }
      ),
      'chess_bullet'
    )
  ).toStrictEqual({ mode: 'chess_bullet', change: 0, pending: false });

  // April has no blitz, so May does not fall back to its own first and last games.
  const may = [
    ratedGame(20, 1200, 'chess_blitz'),
    ratedGame(2, 1100, 'chess_blitz')
  ];
  expect(
    byMode(monthlySummary(may, { games: [], pending: false }), 'chess_blitz')
      ?.change
  ).toBeNull();
  expect(byMode(monthlySummary(may), 'chess_blitz')?.change).toBeNull();
  expect(
    byMode(
      monthlySummary(november, { games: [], pending: true }),
      'chess_rapid'
    )
  ).toStrictEqual({
    mode: 'chess_rapid',
    change: null,
    pending: true
  });
});

test('a day compares its last rating with the rating held at the end of the previous day', () => {
  const blitz = (summary: ReturnType<typeof monthlySummary>) =>
    summary.ratings.find(rating => rating.mode === 'chess_blitz');
  const day = [
    ratedGame(4, 1530, 'chess_blitz'),
    ratedGame(4, 1540, 'chess_blitz'),
    ratedGame(4, 1400, 'chess_rapid')
  ];
  const earlier = [
    ratedGame(2, 1550, 'chess_blitz'),
    ratedGame(2, 1490, 'chess_rapid')
  ];
  expect(
    blitz(monthlySummary(day, { games: earlier, pending: false }))
  ).toStrictEqual({
    mode: 'chess_blitz',
    change: -20,
    pending: false
  });
  expect(needsPriorMonth([...day, ...earlier], 4)).toBe(false);
  expect(needsPriorMonth(day, 4)).toBe(true);
  expect(needsPriorMonth([ratedGame(1, 1500, 'chess_blitz')], 1)).toBe(true);
  expect(
    blitz(
      monthlySummary([ratedGame(1, 1500, 'chess_blitz')], {
        games: [ratedGame(31, 1524, 'chess_blitz')],
        pending: false
      })
    )
  ).toStrictEqual({ mode: 'chess_blitz', change: -24, pending: false });
  expect(
    blitz(monthlySummary(day, { games: [], pending: true }))
  ).toStrictEqual({
    mode: 'chess_blitz',
    change: null,
    pending: true
  });
  expect(
    blitz(
      monthlySummary(day, {
        games: earlier.filter(game => game.mode !== 'chess_blitz'),
        pending: false
      })
    )?.change
  ).toBeNull();
});

test('monthly leaders combine casing, skip missing openings and favor recent ties', () => {
  const other = {
    ...baseGame,
    white: { username: 'Other' },
    opening: 'Italian Game'
  };
  const summary = monthlySummary([
    baseGame,
    other,
    other,
    {
      ...baseGame,
      color: 'white',
      white: baseGame.black,
      black: { username: 'opponent' },
      opening: ' sicilian defense '
    },
    { ...baseGame, white: { username: 'Third' }, opening: undefined }
  ]);
  expect(summary.opponent).toStrictEqual({ name: 'Opponent', count: 2 });
  expect(summary.opening).toStrictEqual({ name: 'Sicilian Defense', count: 2 });
  expect(monthlySummary([{ ...baseGame, opening: ' ' }]).opening).toBe(
    undefined
  );
});
