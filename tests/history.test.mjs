import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DateTime } from 'luxon';
import { loadTs, mount } from './helpers.mjs';

const { defaults, selectGames } = loadTs('src/features/history/filters.ts');
const { historyQuery, historySelection } = loadTs(
  'src/features/history/routing.ts'
);
const { breakdown, dailyStreak, monthlySummary, needsPriorMonth } = loadTs(
  'src/features/history/summary.ts'
);
const GameScorecard = loadTs('src/components/GameScorecard.tsx').default;
const { formatTimeControl } = loadTs('src/components/gamePresentation.ts');
const { default: GameRow } = loadTs(
  'src/features/history/components/GameRow.tsx'
);
const ActivityCalendar = loadTs(
  'src/features/history/components/ActivityCalendar.tsx'
).default;

const baseGame = {
  id: '1',
  timestamp: Date.UTC(2026, 10, 30, 21, 5) / 1000,
  day: 30,
  mode: 'chess_blitz',
  timeControl: '180+2',
  color: 'black',
  white: { username: 'Opponent', rating: 1520 },
  black: { username: 'Example', rating: 1542 },
  outcome: 'win',
  finish: 'Resignation',
  opening: 'Sicilian Defense',
  moves: 38
};

test('History links keep the player and month and omit the default mode', () => {
  const query = {
    username: 'example',
    month: '2026-10',
    mode: 'rapid',
    ref: 'share'
  };
  const next = historyQuery(query, '2026-09', 'chess_blitz');
  assert.deepEqual(next, { ...query, month: '2026-09', mode: 'blitz' });
  assert.deepEqual(historySelection(next, '2026-11'), {
    month: '2026-09',
    mode: 'chess_blitz'
  });
  assert.deepEqual(historyQuery(next, '2026-09', 'all'), {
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
    assert.deepEqual(historySelection({ month, mode: 'Bullet' }, current), {
      month: current,
      mode: 'chess_bullet'
    });
  }

  for (const mode of [undefined, 'all', 'puzzles', ['rapid', 'blitz']]) {
    assert.deepEqual(historySelection({ month: '2000-01', mode }, current), {
      month: '2000-01',
      mode: 'all'
    });
  }
});

test('a shared History URL opens the requested calendar and filtered games immediately', () => {
  const query = { username: 'example', month: '2025-09', mode: 'blitz' };
  const History = loadTs('src/pages/history.tsx', {
    'next/router': { useRouter: () => ({ query }) },
    '@/hooks/useRouteUsername': () => query.username,
    '@/features/history/hooks/useGameArchive': (username, month) => {
      assert.equal(username, query.username);

      if (month !== null)
        assert.ok(month === query.month || month === '2025-08');

      return {
        games: [baseGame, { ...baseGame, id: '2', mode: 'chess_rapid' }]
      };
    }
  }).default;
  const html = renderToStaticMarkup(createElement(History));
  assert.match(html, /September 2025/);
  assert.match(html, />This Month<\/button>/);
  assert.match(html, /1 Game · 1 Active Day/);
  assert.match(html, /1–1 of 1 Game/);
  assert.match(html, /<h2[^>]*>Games\s*<\/h2>/);
});

test('History resets the list on filter and route changes, keeping the day until the month changes', t => {
  const query = { username: 'example', month: '2025-09' };
  const mounted = mount(
    react =>
      loadTs('src/features/history/hooks/useHistoryFilters.ts', {
        react,
        'next/router': { useRouter: () => ({ query }) }
      }).default
  );
  t.after(() => mounted.cleanup());
  const render = () => mounted.render('history');

  function expandOnSecondPage() {
    render().list.toggleGame('first');
    render().list.changePage(1);
    assert.equal(render().list.page, 1);
    assert.equal(render().list.expanded, undefined);
    render().list.toggleGame('game');
    assert.equal(render().list.expanded, 'game');
  }

  function checkReset(day) {
    // Route changes schedule a second render to reset local state.
    render();
    const { filters, list } = render();
    assert.equal(list.page, 0);
    assert.equal(list.expanded, undefined);
    assert.equal(filters.day, day);
  }

  expandOnSecondPage();
  render().update({ day: 4 });
  checkReset(4);
  expandOnSecondPage();
  render().update({ term: 'rival' });
  checkReset(4);
  expandOnSecondPage();
  query.mode = 'rapid';
  checkReset(4);
  expandOnSecondPage();
  query.month = '2025-08';
  checkReset(null);
  assert.equal(render().filters.term, 'rival');
});

test('History separates the selected date from the filtered game count', () => {
  const games = [
    'win',
    'draw',
    'loss',
    'win',
    'loss',
    'win',
    'loss',
    'win'
  ].map((outcome, i) => ({ ...baseGame, id: String(i), day: 4, outcome }));
  const filters = { ...defaults, day: 4 };
  const History = loadTs('src/pages/history.tsx', {
    'next/router': { useRouter: () => ({ query: { month: '2025-09' } }) },
    '@/hooks/useRouteUsername': () => 'example',
    '@/features/history/hooks/useGameArchive': () => ({ games }),
    '@/features/history/filters': { selectGames, defaults: filters }
  }).default;
  const render = () =>
    renderToStaticMarkup(createElement(History))
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');
  const all = render();
  assert.match(all, /September 4 Full Month/);
  assert.match(all, /September 4 8 Games/);
  assert.match(all, /4 Wins.*1 Draw.*3 Losses/);
  assert.match(all, /1–6 of 8 Games/);

  filters.result = 'draw';
  const draws = render();
  assert.match(draws, /September 4 8 Games/);
  assert.match(draws, /1–1 of 1 Game\b/);
});

test('History keeps the UTC note by the heading and hides list controls for empty months', () => {
  let games = [];
  const History = loadTs('src/pages/history.tsx', {
    'next/router': { useRouter: () => ({ query: {} }) },
    '@/hooks/useRouteUsername': () => 'example',
    '@/features/history/hooks/useGameArchive': () => ({ games })
  }).default;
  const render = () => renderToStaticMarkup(createElement(History));
  const empty = render();
  assert.match(
    empty,
    /Game History.*Rated Standard Games · Dates in UTC.*Game Format/
  );
  assert.match(empty, /No Rated Standard Games This Month/);
  assert.doesNotMatch(empty, /Newest First|Previous Games|Next Games/);

  games = [baseGame];
  const populated = render();
  assert.match(populated, /Newest First/);
  assert.match(populated, /1–1 of 1 Game/);
  assert.match(populated, /Next Games/);
});

test('History shows placeholders only while the month is pending, without announcing false totals', () => {
  let archive = {};
  const History = loadTs('src/pages/history.tsx', {
    'next/router': { useRouter: () => ({ query: {} }) },
    '@/hooks/useRouteUsername': () => 'example',
    '@/features/history/hooks/useGameArchive': () => archive
  }).default;
  const render = () => renderToStaticMarkup(createElement(History));
  const pending = render();
  assert.match(pending, /Loading games/);
  assert.match(
    pending,
    /Previous Month.*data-slot="skeleton".*Game List.*aria-busy="true".*data-slot="skeleton"/
  );
  assert.doesNotMatch(
    pending,
    /0 Games|0 Active Days|No Matching Games|No Rated Standard Games/
  );

  archive = { error: 'Archive unavailable' };
  const failed = render();
  assert.match(failed, /Archive unavailable.*Try Again/);
  assert.doesNotMatch(failed, /data-slot="skeleton"|0 Games|0 Active Days/);

  archive = { games: [] };
  const empty = render();
  assert.match(empty, /0 Games.*0 Active Days.*No Rated Standard Games/);
  assert.doesNotMatch(empty, /data-slot="skeleton"/);
});

test('time controls keep min and sec lowercase', () => {
  assert.equal(formatTimeControl('600'), '10 min');
  assert.equal(formatTimeControl('30'), '30 sec');
  assert.equal(formatTimeControl('90+1'), '90 sec | 1');
  assert.equal(formatTimeControl('180+2'), '3 | 2');
});

test('GameRow displays the player rating instead of a UTC timestamp', () => {
  const html = renderToStaticMarkup(
    createElement(GameRow, {
      game: baseGame,
      expanded: false,
      toggle: () => {}
    })
  );
  assert.ok(html.includes('1542'));
  assert.doesNotMatch(html, /21:05/);
});

test('GameRow identifies the profile player’s side and the opposing player’s rating', () => {
  for (const [game, side] of [
    [baseGame, 'Black'],
    [
      {
        ...baseGame,
        color: 'white',
        white: baseGame.black,
        black: baseGame.white
      },
      'White'
    ]
  ]) {
    const html = renderToStaticMarkup(
      createElement(GameRow, { game, expanded: false, toggle: () => {} })
    );
    const text = html.replace(/<[^>]+>/g, '');
    assert.ok(text.startsWith('Opponent (1520)'));
    assert.ok(text.includes('Played as ' + side));
    assert.match(html, new RegExp(`title="Played as ${side}"`));
  }
});

test('Scorecard links to Chess.com review only when a game URL is available', () => {
  const withUrl = renderToStaticMarkup(
    createElement(GameScorecard, {
      game: { ...baseGame, url: 'https://www.chess.com/game/live/123456789' }
    })
  );
  assert.match(
    withUrl,
    /<a[^>]*href="https:\/\/www\.chess\.com\/game\/live\/123456789"[^>]*target="_blank"[^>]*rel="noopener noreferrer"[^>]*aria-label="Review Game on Chess\.com"[^>]*><span[^>]*>Review Game on Chess\.com/
  );

  const withoutUrl = renderToStaticMarkup(
    createElement(GameScorecard, { game: baseGame })
  );
  assert.doesNotMatch(withoutUrl, /Review Game on Chess\.com/);
});

test('scorecard always shows White, the White–Black score, then Black', () => {
  for (const [color, outcome, score] of [
    ['black', 'win', '0–1'],
    ['black', 'loss', '1–0'],
    ['black', 'draw', '½–½'],
    ['white', 'win', '1–0'],
    ['white', 'loss', '0–1'],
    ['white', 'draw', '½–½']
  ]) {
    const game = { ...baseGame, color, outcome };
    const html = renderToStaticMarkup(createElement(GameScorecard, { game }));
    const text = html.replace(/<[^>]+>/g, '');
    assert.match(text, new RegExp('Opponent.*' + score + '.*Example'));
    assert.match(text, /Sicilian Defense.*38 Moves/);
  }
});

test('November 30 keeps its actual rates under Wins and Full Month restores monthly totals', () => {
  const games = ['win', 'loss', 'draw', 'win', 'loss'].map((outcome, i) => ({
    ...baseGame,
    id: String(i),
    day: i === 4 ? 29 : 30,
    outcome
  }));
  const stats = period =>
    breakdown(period).map(({ count, rate }) => [count, rate]);

  for (const result of ['all', 'win']) {
    const { period, rows, daily } = selectGames(
      games,
      { ...defaults, day: 30, result },
      0
    );
    assert.deepEqual(
      rows.map(g => g.id),
      result === 'win' ? ['0', '3'] : ['0', '1', '2', '3']
    );
    assert.deepEqual(stats(period), [
      [2, '50%'],
      [1, '25%'],
      [1, '25%']
    ]);
    assert.equal(daily.size, 2);
    assert.equal(daily.get(30).length, 4);
  }

  const full = selectGames(games, { ...defaults, result: 'win' }, 0);
  assert.equal(full.total, 2);
  assert.deepEqual(stats(full.period), [
    [2, '40%'],
    [1, '20%'],
    [2, '40%']
  ]);
  assert.deepEqual(selectGames(games, defaults, 0).rows, games);
});

test('player color narrows the calendar and rates before filtering results', () => {
  const white = {
    ...baseGame,
    id: '2',
    color: 'white',
    outcome: 'loss',
    white: baseGame.black,
    black: baseGame.white
  };
  const games = [baseGame, white];
  assert.deepEqual(selectGames(games, defaults, 0).rows, games);

  for (const game of games) {
    const filters = {
      ...defaults,
      color: game.color,
      term: 'Opponent',
      day: 30
    };
    const selection = selectGames(games, filters, 0);
    assert.deepEqual(selection.daily.get(30), [game]);
    assert.deepEqual(selection.rows, [game]);

    const wins = selectGames(games, { ...filters, result: 'win' }, 0);
    assert.deepEqual(wins.period, [game]);
    assert.equal(wins.total, game.outcome === 'win' ? 1 : 0);
  }
});

test('mode and opponent narrow the calendar before day, result and pagination', () => {
  const games = Array.from({ length: 8 }, (_, i) => ({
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
  const filters = {
    ...defaults,
    mode: 'chess_blitz',
    term: '  pOnEn  ',
    day: 30,
    result: 'win'
  };
  const first = selectGames(games, filters, 0);
  assert.deepEqual([...first.daily.keys()], [30, 29]);
  assert.equal(first.daily.get(29)[0].id, 'other day');
  assert.equal(first.period.length, 8);
  assert.equal(first.total, 7);
  assert.deepEqual(
    first.rows.map(g => g.id),
    ['0', '2', '3', '4', '5', '6']
  );
  const next = selectGames(games, filters, 1);
  assert.deepEqual(next.period, first.period);
  assert.equal(next.total, 7);
  assert.equal(next.start, 6);
  assert.deepEqual(
    next.rows.map(g => g.id),
    ['7']
  );
});

test('a filtered-out day has zero counts, dashes, and an enabled date to clear it', () => {
  const filters = { ...defaults, day: 30, term: 'Example' };
  const selection = selectGames([baseGame], filters, 0);
  assert.equal(selection.daily.size, 0);
  assert.equal(selection.total, 0);
  assert.deepEqual(breakdown(selection.period), [
    { outcome: 'win', count: 0, rate: '—' },
    { outcome: 'draw', count: 0, rate: '—' },
    { outcome: 'loss', count: 0, rate: '—' }
  ]);
  const html = renderToStaticMarkup(
    createElement(ActivityCalendar, {
      ...selection,
      month: DateTime.utc(2026, 11),
      current: DateTime.utc(2026, 12),
      day: 30,
      open: true
    })
  );
  const selected = html.match(
    /<button[^>]+aria-label="November 30, 2026 · 0 Games"[^>]*>/
  )[0];
  assert.match(selected, /aria-pressed="true"/);
  assert.doesNotMatch(selected, / disabled=/);
  assert.match(html, /aria-label="November 29, 2026 · 0 Games"[^>]* disabled=/);
  assert.equal(html.match(/—/g).length, 3);
});

test('This Month is available only for months before the current UTC month', () => {
  const current = DateTime.utc(2027, 1);
  const render = month =>
    renderToStaticMarkup(
      createElement(ActivityCalendar, {
        current,
        month,
        open: true,
        day: null,
        daily: new Map(),
        period: []
      })
    );
  assert.match(
    render(current.minus({ months: 1 })),
    /title="This Month"[^>]*>This Month<\/button>/
  );
  assert.doesNotMatch(render(DateTime.utc(2027, 1)), />This Month</);
  assert.doesNotMatch(render(current.plus({ months: 1 })), />This Month</);
});

test('calendar starts on Sunday and positions the first day in the correct column', () => {
  for (const [month, column] of [
    [11, 1],
    [8, 7],
    [12, 3]
  ]) {
    const html = renderToStaticMarkup(
      createElement(ActivityCalendar, {
        month: DateTime.utc(2026, month),
        current: DateTime.utc(2026, 12),
        open: true,
        day: null,
        daily: new Map([[1, [baseGame]]]),
        period: [baseGame]
      })
    );
    assert.match(html, />Su<.*>Mo<.*>Tu<.*>We<.*>Th<.*>Fr<.*>Sa</);
    assert.match(
      html,
      new RegExp('grid-column-start:' + column + '.*? 1, 2026 · 1 Game"')
    );
  }
});

// Run the hook with a single effect, including dependency changes and cleanup.
function archiveHook(t) {
  const requests = [];
  t.mock.method(globalThis, 'fetch', (url, { signal }) => {
    const { promise, resolve } = Promise.withResolvers();
    requests.push({ url, signal, resolve });

    return promise;
  });
  const state = [];
  let index, previous, cleanup;
  const renderHook = loadTs('src/features/history/hooks/useGameArchive.ts', {
    react: {
      useState(initial) {
        const slot = index++;

        if (!(slot in state)) state[slot] = initial;

        return [
          state[slot],
          value => {
            state[slot] =
              typeof value === 'function' ? value(state[slot]) : value;
          }
        ];
      },
      useEffect(effect, deps) {
        if (previous && deps.every((dep, i) => dep === previous[i])) return;

        cleanup?.();
        previous = deps;
        cleanup = effect();
      }
    }
  }).default;
  t.after(() => cleanup?.());

  return {
    requests,
    render(username = 'example', month = '2026-11') {
      index = 0;

      return renderHook(username, month);
    },
    async reply(i, body, status = 200) {
      requests[i].resolve(Response.json(body, { status }));
      await new Promise(resolve => setImmediate(resolve));
    }
  };
}

test('month and player changes cancel stale requests and ignore out-of-order results', async t => {
  const { requests, render, reply } = archiveHook(t);
  assert.equal(render().games, undefined);
  assert.equal(
    requests[0].url,
    '/api/history?username=example&month=2026-11&v=2'
  );
  render('example', '2026-10');
  assert.ok(requests[0].signal.aborted);
  render('other', '2026-10');
  assert.ok(requests[1].signal.aborted);
  await reply(2, { games: [baseGame] });
  await reply(1, { games: [] });
  await reply(0, { error: 'stale' }, 502);
  assert.deepEqual(render('other', '2026-10').games, [baseGame]);
  assert.equal(requests.length, 3);
  assert.equal(render('next', '2026-10').games, undefined);
  await reply(3, { games: [baseGame] });
  assert.equal(render('next', '2026-09').games, undefined);
});

test('retry clears the error and starts a new request for the same archive', async t => {
  const { requests, render, reply } = archiveHook(t);
  render();
  await reply(0, { error: 'Unavailable' }, 502);
  const failed = render();
  assert.equal(failed.error, 'Unavailable');
  failed.retry();
  assert.equal(render().error, undefined);
  assert.equal(requests[1].url, requests[0].url);
  await reply(1, { games: [] });
  assert.deepEqual(render().games, []);
  assert.equal(requests.length, 2);
});

test('malformed success responses show a retryable error instead of loading forever', async t => {
  const { render, reply } = archiveHook(t);
  render();
  await reply(0, { games: null });
  assert.match(render().error, /try again/i);
});

test('History actions preserve the viewed color and mode, with accessible mobile labels', () => {
  for (const mode of ['rapid', 'blitz', 'bullet']) {
    for (const color of ['white', 'black']) {
      const game = {
        ...baseGame,
        color,
        mode: 'chess_' + mode,
        url: 'https://www.chess.com/game/live/456'
      };
      const first = game[color].username;
      const second = game[color === 'white' ? 'black' : 'white'].username;
      const html = renderToStaticMarkup(
        createElement(GameRow, { game, expanded: true })
      );
      const links = html.match(/<a [^>]*>/g);
      assert.equal(links.length, 2);
      assert.ok(html.indexOf('</button>') < html.indexOf(links[0]));
      assert.ok(links[0].includes('href="' + game.url + '"'));
      assert.match(links[0], /aria-label="Review Game on Chess.com"/);
      assert.ok(
        links[1].includes(`aria-label="Compare ${first} With ${second}"`)
      );
      assert.ok(
        links[1].includes(
          `href="/compare?username=${first.toLowerCase()}&amp;opponent=${second.toLowerCase()}&amp;mode=${mode}"`
        )
      );
      assert.doesNotMatch(links[1], /target=/);

      for (const link of links) assert.match(link, /min-h-11/);

      assert.match(html, /Review Game ↗/);
      assert.match(html, /Compare Players/);
      assert.ok(html.includes('Compare With ' + second));
    }
  }
});

test('missing review URL leaves Compare alone and meetings never link back to Compare', () => {
  const html = renderToStaticMarkup(
    createElement(GameScorecard, { game: baseGame })
  );
  assert.equal(html.match(/<a /g).length, 1);
  assert.match(html, /href="\/compare\?username=example/);
  const review = renderToStaticMarkup(
    createElement(GameScorecard, {
      game: { ...baseGame, url: 'https://www.chess.com/game/live/456' },
      showCompare: false
    })
  );
  assert.match(review, /Review Game on Chess.com/);
  assert.doesNotMatch(review, /\/compare/);
});

test('daily streaks prefer the longest qualifying win run over closing losses', () => {
  const streak = (...results) =>
    dailyStreak(results.map(outcome => ({ outcome })));
  assert.equal(streak(), null);
  assert.equal(streak('win', 'win'), null);
  assert.equal(streak('win', 'win', 'draw', 'win', 'win'), null);
  assert.deepEqual(streak('loss', 'loss', 'loss', 'win', 'win', 'win'), {
    outcome: 'win',
    count: 3
  });
  assert.deepEqual(
    streak('win', 'win', 'win', 'loss', 'win', 'win', 'win', 'win', 'win'),
    { outcome: 'win', count: 5 }
  );
  assert.equal(streak('draw', 'draw', 'draw'), null);
  assert.deepEqual(streak('win', 'win', 'win', 'draw', 'win'), {
    outcome: 'win',
    count: 3
  });
  assert.deepEqual(streak('loss', 'loss', 'loss', 'loss', 'win'), {
    outcome: 'loss',
    count: 4
  });
});

test('daily headers use the whole day before result filtering and pagination', () => {
  const games = [
    'win',
    'win',
    'win',
    'loss',
    'win',
    'win',
    'win',
    'win',
    'win'
  ].map((outcome, i) => ({ ...baseGame, outcome, day: i < 7 ? 30 : 29 }));
  const { daily, rows } = selectGames(games, { ...defaults, result: 'win' }, 1);
  assert.equal(rows.length, 2);
  assert.deepEqual(dailyStreak(daily.get(30)), { outcome: 'win', count: 3 });
  assert.equal(dailyStreak(daily.get(29)), null);
});

test('History keeps the longest win streak in both daily headers after a draw', () => {
  const games = Array.from({ length: 5 }, (_, i) => ({
    ...baseGame,
    id: String(i)
  }));
  const filters = { ...defaults };
  const History = loadTs('src/pages/history.tsx', {
    'next/router': { useRouter: () => ({ query: { month: '2025-09' } }) },
    '@/hooks/useRouteUsername': () => 'example',
    '@/features/history/hooks/useGameArchive': () => ({ games }),
    '@/features/history/filters': { selectGames, defaults: filters }
  }).default;
  const render = () => renderToStaticMarkup(createElement(History));
  games[0].outcome = 'draw';
  assert.match(render(), /4-game win streak/);
  filters.day = 30;
  filters.result = 'win';
  assert.match(render(), /4-game win streak/);
});

test('a month compares its last rating with the rating held at the end of the previous month', () => {
  const rated = (day, rating, mode = 'chess_rapid') => ({
    ...baseGame,
    day,
    mode,
    black: { username: 'Example', rating }
  });
  const byMode = (summary, mode) =>
    summary.ratings.find(rating => rating.mode === mode);
  // Newest first. Day endings are +5, +9, -10, -3, and -8 from October's 1279,
  // so the month is 1272 - 1279 = -7. The oldest rating inside November is 1284.
  const november = [
    rated(14, 1272),
    rated(12, 1280),
    rated(10, 1283),
    rated(8, 1293),
    rated(1, 1284),
    { ...rated(1, 1284), black: { username: 'Example' } }
  ];
  const october = [rated(31, 1279), rated(31, 900, 'chess_blitz')];
  assert.deepEqual(
    byMode(
      monthlySummary(november, { games: october, pending: false }),
      'chess_rapid'
    ),
    {
      mode: 'chess_rapid',
      change: -7,
      pending: false
    }
  );
  assert.equal(needsPriorMonth(november, null), true);
  assert.equal(needsPriorMonth([], null), false);
  assert.deepEqual(
    byMode(
      monthlySummary([rated(3, 1284)], {
        games: october,
        pending: false
      }),
      'chess_rapid'
    ),
    { mode: 'chess_rapid', change: 5, pending: false }
  );
  assert.deepEqual(
    byMode(
      monthlySummary(
        [rated(3, 1500, 'chess_bullet'), rated(3, 1500, 'chess_bullet')],
        {
          games: [rated(28, 1500, 'chess_bullet')],
          pending: false
        }
      ),
      'chess_bullet'
    ),
    { mode: 'chess_bullet', change: 0, pending: false }
  );

  // April has no blitz, so May does not fall back to its own first and last games.
  const may = [rated(20, 1200, 'chess_blitz'), rated(2, 1100, 'chess_blitz')];
  assert.equal(
    byMode(monthlySummary(may, { games: [], pending: false }), 'chess_blitz')
      .change,
    null
  );
  assert.equal(byMode(monthlySummary(may), 'chess_blitz').change, null);
  assert.deepEqual(
    byMode(
      monthlySummary(november, { games: [], pending: true }),
      'chess_rapid'
    ),
    {
      mode: 'chess_rapid',
      change: null,
      pending: true
    }
  );
});

test('a day compares its last rating with the rating held at the end of the previous day', () => {
  const rated = (day, rating, mode = 'chess_blitz') => ({
    ...baseGame,
    day,
    mode,
    black: { username: 'Example', rating }
  });
  const blitz = summary =>
    summary.ratings.find(rating => rating.mode === 'chess_blitz');
  const day = [rated(4, 1530), rated(4, 1540), rated(4, 1400, 'chess_rapid')];
  const earlier = [rated(2, 1550), rated(2, 1490, 'chess_rapid')];
  assert.deepEqual(
    blitz(monthlySummary(day, { games: earlier, pending: false })),
    {
      mode: 'chess_blitz',
      change: -20,
      pending: false
    }
  );
  assert.equal(needsPriorMonth([...day, ...earlier], 4), false);
  assert.equal(needsPriorMonth(day, 4), true);
  assert.equal(needsPriorMonth([rated(1, 1500)], 1), true);
  assert.deepEqual(
    blitz(
      monthlySummary([rated(1, 1500)], {
        games: [rated(31, 1524)],
        pending: false
      })
    ),
    { mode: 'chess_blitz', change: -24, pending: false }
  );
  assert.deepEqual(blitz(monthlySummary(day, { games: [], pending: true })), {
    mode: 'chess_blitz',
    change: null,
    pending: true
  });
  assert.equal(
    blitz(
      monthlySummary(day, {
        games: earlier.filter(game => game.mode !== 'chess_blitz'),
        pending: false
      })
    ).change,
    null
  );
});

test('History applies the previous-month baseline to the month and keeps each day', () => {
  const rated = (day, rating, mode = 'chess_rapid') => ({
    ...baseGame,
    id: `${mode}-${day}-${rating}`,
    day,
    mode,
    black: { username: 'Example', rating }
  });
  const november = [
    rated(14, 1272),
    rated(12, 1280),
    rated(10, 1283),
    rated(8, 1293),
    rated(1, 1284)
  ];
  const filters = { ...defaults };
  let october = null;
  const requested = [];
  const History = loadTs('src/pages/history.tsx', {
    'next/router': {
      useRouter: () => ({
        query: { username: 'rdefazio', month: '2026-11', mode: 'blitz' }
      })
    },
    '@/hooks/useRouteUsername': () => 'rdefazio',
    '@/features/history/hooks/useGameArchive': (username, month) => {
      assert.equal(username, 'rdefazio');
      requested.push(month);

      if (month === '2026-10') return october ? { games: october } : {};

      if (month === '2026-11') return { games: november };

      return { games: [] };
    },
    '@/features/history/filters': { selectGames, defaults: filters }
  }).default;
  const render = () => renderToStaticMarkup(createElement(History));
  const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  requested.length = 0;
  const pending = render();
  assert.deepEqual(requested, ['2026-11', '2026-10']);
  assert.match(
    pending,
    /title="Change from the rating at the end of the previous month"/
  );
  assert.match(text(pending), /Loading rating change/);
  assert.doesNotMatch(text(pending), /Rapid -7|Rapid -12/);

  october = [rated(31, 1279)];
  filters.result = 'loss';
  filters.color = 'white';
  filters.term = 'nobody';
  const month = text(render());
  assert.match(month, /Rapid -7/);
  assert.match(month, /No Matching Games/);
  assert.doesNotMatch(month, /Rapid -12/);

  filters.day = 1;
  assert.match(text(render()), /November 1, 2026 Rating Change.*Rapid \+5/);
  filters.day = 14;
  requested.length = 0;
  const fourteenth = render();
  assert.deepEqual(requested, ['2026-11', null]);
  assert.match(
    fourteenth,
    /title="Change from the rating at the end of the previous day"/
  );
  assert.match(text(fourteenth), /November 14, 2026 Rating Change.*Rapid -8/);
});

test('History leaves a format blank when the previous month has none and never requests before 2000-01', () => {
  const blitz = (id, day, rating) => ({
    ...baseGame,
    id,
    day,
    black: { username: 'Example', rating }
  });

  function renderMonth(monthKey, gamesFor) {
    const requested = [];
    const History = loadTs('src/pages/history.tsx', {
      'next/router': {
        useRouter: () => ({ query: { month: monthKey, username: 'rdefazio' } })
      },
      '@/hooks/useRouteUsername': () => 'rdefazio',
      '@/features/history/hooks/useGameArchive': (username, month) => {
        requested.push(month);

        return { games: gamesFor(month) };
      }
    }).default;
    const html = renderToStaticMarkup(createElement(History));

    return {
      requested,
      text: html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
    };
  }

  const may = renderMonth('2026-05', month => {
    if (month === '2026-05')
      return [blitz('late', 20, 1200), blitz('early', 2, 1100)];

    if (month === '2026-04') return [];

    throw new Error('requested ' + month);
  });
  assert.deepEqual(may.requested, ['2026-05', '2026-04']);
  assert.match(may.text, /May 2026 Rating Change Rapid — Blitz — Bullet —/);
  assert.doesNotMatch(may.text, /Blitz \+100|Blitz -100/);

  const first = renderMonth('2000-01', month => {
    if (month === '2000-01')
      return [blitz('late', 20, 1500), blitz('early', 2, 1400)];

    if (month === null) return [];

    throw new Error('requested ' + month);
  });
  assert.deepEqual(first.requested, ['2000-01', null]);
  assert.match(first.text, /January 2000 Rating Change.*Blitz —/);
  assert.doesNotMatch(first.text, /Blitz \+100|Blitz -100/);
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
  assert.deepEqual(summary.opponent, { name: 'Opponent', count: 2 });
  assert.deepEqual(summary.opening, { name: 'Sicilian Defense', count: 2 });
  assert.equal(
    monthlySummary([{ ...baseGame, opening: ' ' }]).opening,
    undefined
  );
});

test('a selected date scopes the summary to that day and leaves other filters out', () => {
  const player = { username: 'Example', rating: 1542 };
  const dayGame = (id, rating) => ({
    ...baseGame,
    id,
    day: 4,
    white: { username: 'Chapaev136', rating: 1500 },
    black: { username: 'Example', rating },
    opening: 'Englund Gambit'
  });
  const other = {
    ...baseGame,
    day: 5,
    white: { username: 'Other', rating: 1400 },
    black: { ...player, rating: 1600 },
    opening: 'Italian Game'
  };
  const games = [
    dayGame('1', 1530),
    dayGame('2', 1542),
    { ...other, id: '3' },
    { ...other, id: '4', mode: 'chess_rapid' },
    { ...other, id: '5', mode: 'chess_rapid' }
  ];
  const filters = { ...defaults, day: 4, result: 'loss' };
  let prior = {};
  const History = loadTs('src/pages/history.tsx', {
    'next/router': {
      useRouter: () => ({ query: { month: '2025-09', mode: 'rapid' } })
    },
    '@/hooks/useRouteUsername': () => 'example',
    '@/features/history/hooks/useGameArchive': (username, month) => {
      if (month === '2025-08') return prior;

      if (month === null) return {};

      return { games };
    },
    '@/features/history/filters': { selectGames, defaults: filters }
  }).default;
  const render = () => renderToStaticMarkup(createElement(History));
  const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  const dayHtml = render();
  const day = text(dayHtml);
  assert.match(
    dayHtml,
    /title="Change from the rating at the end of the previous day"/
  );
  assert.match(dayHtml, /aria-label="September 4, 2025 Summary"/);
  assert.match(day, /September 4, 2025 Rating Change/);
  assert.match(day, /Loading rating change/);
  assert.match(dayHtml, /data-slot="skeleton"/);
  assert.doesNotMatch(day, /Blitz -20|Blitz -12/);

  prior = {
    games: [
      {
        ...baseGame,
        day: 31,
        black: { username: 'Example', rating: 1550 },
        white: { username: 'August', rating: 1400 },
        opening: 'Vienna Game'
      }
    ]
  };
  const loaded = text(render());
  assert.match(loaded, /Blitz -20/);
  assert.match(loaded, /Rapid —/);
  assert.doesNotMatch(loaded, /Loading rating change|August|Vienna Game/);
  assert.match(
    day,
    /Chapaev136 2 Games Most Common Opening Englund Gambit 2 Games/
  );
  assert.doesNotMatch(
    day,
    /September 2025 Rating Change|Other|Italian Game|-70/
  );

  filters.day = null;
  const monthHtml = render();
  const month = text(monthHtml);
  assert.match(
    monthHtml,
    /title="Change from the rating at the end of the previous month"/
  );
  assert.match(month, /September 2025 Rating Change/);
  assert.match(month, /Blitz -20/);
  assert.match(month, /Rapid —/);
  assert.match(month, /Other 3 Games Most Common Opening Italian Game 3 Games/);
  assert.doesNotMatch(month, /September 4, 2025 Rating Change|Blitz -70/);
});

test('monthly summary includes games outside the selected mode and hides for empty months', () => {
  let games = [baseGame, { ...baseGame, mode: 'chess_rapid' }];
  const History = loadTs('src/pages/history.tsx', {
    'next/router': {
      useRouter: () => ({ query: { month: '2025-09', mode: 'blitz' } })
    },
    '@/hooks/useRouteUsername': () => 'example',
    '@/features/history/hooks/useGameArchive': () => ({ games })
  }).default;
  const render = () => renderToStaticMarkup(createElement(History));
  assert.match(
    render(),
    /September 2025 Rating Change.*Opponent<.*2 Games.*Sicilian Defense.*2 Games.*1–1 of 1 Game/
  );
  games = [];
  assert.doesNotMatch(render(), /Rating Change/);
});
