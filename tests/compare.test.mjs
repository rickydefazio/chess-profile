import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadTs, mount } from './helpers.mjs';

const { parsePlayerInput } = loadTs('src/domain/username.ts');
const { compareUrl } = loadTs('src/lib/compareUrl.ts');
const { parseCompareSelection, duplicateError, usernameError } = loadTs(
  'src/features/compare/routing.ts'
);
const { readComparePeriod, rememberComparePeriod } = loadTs(
  'src/features/compare/periods.ts'
);
const { calculateMatchForecast } = loadTs('src/features/compare/forecast.ts');
const { archiveMonths, recentGames, recentOpponents, headToHead } = loadTs(
  'src/features/compare/games.ts'
);
const { archiveGames } = loadTs('src/server/services/history.ts');
const { compactGame } = loadTs('src/server/chesscom/gameDetails.ts');
const { default: HeadToHeadResults } = loadTs(
  'src/features/compare/components/HeadToHeadResults.tsx'
);
const now = Date.UTC(2026, 11, 12, 14) / 1000;
const rapid = 'chess_rapid';
const day = 86400;

test('Compare starts empty and shared links restore both players and mode', () => {
  assert.equal(compareUrl(), '/compare');
  assert.deepEqual(parseCompareSelection({}), {
    username: '',
    opponent: '',
    mode: rapid,
    error: ''
  });
  assert.equal(parseCompareSelection({ opponent: 'Rival' }).username, '');

  for (const mode of ['rapid', 'blitz', 'bullet']) {
    const url = compareUrl('@Example', 'Rival', 'chess_' + mode);
    assert.equal(url, '/compare?username=example&opponent=rival&mode=' + mode);
    const pair = parseCompareSelection(
      Object.fromEntries(new URL(url, 'https://example.org').searchParams)
    );
    assert.deepEqual(pair, {
      username: 'example',
      opponent: 'rival',
      mode: 'chess_' + mode,
      error: ''
    });
  }

  assert.equal(parseCompareSelection({ mode: 'all' }).mode, rapid);
});

test('Compare carries over the viewed player and starts fresh when reselected', () => {
  const router = { pathname: '/history', query: { username: 'example' } };
  const Navigation = loadTs('src/components/layout/Navigation.tsx', {
    'next/router': { useRouter: () => router }
  }).default;
  const render = () => renderToStaticMarkup(createElement(Navigation));
  assert.match(render(), /href="\/compare\?username=example"/);
  router.pathname = '/';
  assert.match(render(), /href="\/compare\?username=example"/);
  router.pathname = '/compare';
  Object.assign(router.query, { opponent: 'rival', mode: 'bullet' });
  const html = render();
  assert.match(html, /href="\/\?username=example"/);
  assert.match(html, /href="\/history\?username=example"/);
  assert.doesNotMatch(html, /opponent=|mode=/);
  assert.match(html, /href="\/compare"/);
});

test('invalid and duplicate handles never replace the other side', () => {
  assert.equal(parsePlayerInput('  @First Player_1 '), 'first-player_1');

  for (const invalid of [
    '@',
    'a/b',
    'a'.repeat(101),
    'https://other.org/member/test',
    ['test']
  ]) {
    assert.equal(parsePlayerInput(invalid), '');
    const pair = parseCompareSelection({
      username: invalid,
      opponent: 'Valid'
    });
    assert.equal(pair.error, usernameError);
    assert.equal(pair.username, '');
    assert.equal(pair.opponent, 'valid');
  }

  for (const opponent of [
    'EXAMPLE',
    '@Example',
    'https://www.chess.com/member/Example/?ref=share'
  ]) {
    const pair = parseCompareSelection({ username: 'example', opponent });
    assert.equal(pair.error, duplicateError);
    assert.equal(pair.username, 'example');
    assert.equal(pair.opponent, '');
  }
});

function mountEditor(t, lookup, confirm) {
  const mounted = mount(
    react =>
      loadTs('src/features/compare/hooks/usePlayerSelection.ts', { react })
        .default
  );
  t.after(() => mounted.cleanup());

  return (mode = 'rapid') =>
    mounted.render('matchup', {
      selection: parseCompareSelection({ username: 'example', mode }),
      first: { name: 'Example' },
      second: { name: '' },
      lookup,
      confirm
    });
}

test('the editor rejects duplicate input and aliases, and a failed selection can be retried', async t => {
  let failed = false;
  const lookup = t.mock.fn(async name => {
    if (name === 'rival' && !failed) {
      failed = true;

      throw new Error('unavailable');
    }

    return { profile: { username: name === 'alias' ? 'Example' : name } };
  });
  const confirm = t.mock.fn();
  const render = mountEditor(t, lookup, confirm);

  await render().choose('@EXAMPLE');
  assert.equal(render().problem, duplicateError);
  assert.equal(lookup.mock.callCount(), 0);
  await render().choose('alias');
  assert.equal(render().problem, duplicateError);
  await render().choose('Rival');
  assert.match(render().problem, /try again/i);
  assert.equal(render().busy, false);
  assert.equal(confirm.mock.callCount(), 0);

  await render().choose(render().draft);
  assert.deepEqual(confirm.mock.calls[0].arguments, [
    { username: 'example', opponent: 'rival', mode: rapid },
    'opponent'
  ]);
});

test('the editor ignores cancelled lookups and confirms with the latest format', async t => {
  const pending = Promise.withResolvers();
  const confirm = t.mock.fn();
  const render = mountEditor(
    t,
    async name =>
      name === 'example' ? { profile: { username: name } } : pending.promise,
    confirm
  );

  const cancelled = render().choose('old');
  assert.equal(render().busy, true);
  render().cancel();
  assert.equal(render().draft, '');
  const current = render().choose('rival');
  render('blitz');
  pending.resolve({ profile: { username: 'Rival' } });
  await Promise.all([cancelled, current]);
  assert.equal(confirm.mock.callCount(), 1);
  assert.deepEqual(confirm.mock.calls[0].arguments, [
    { username: 'example', opponent: 'rival', mode: 'chess_blitz' },
    'opponent'
  ]);
});

test('archive months cross years in UTC and include a cutoff on the last day of a month', () => {
  const january = Date.UTC(2027, 0, 29, 23, 59, 59) / 1000;
  assert.deepEqual(archiveMonths(january), [
    '2027-01',
    '2026-12',
    '2026-11',
    '2026-10'
  ]);
  assert.deepEqual(archiveMonths(january, 30), ['2027-01', '2026-12']);
  assert.deepEqual(archiveMonths(Date.UTC(2024, 2, 1) / 1000, 30), [
    '2024-03',
    '2024-02',
    '2024-01'
  ]);
});

test('six months and one year clamp UTC month ends and include the exact cutoff', () => {
  for (const [period, end, start, count] of [
    ['6m', '2024-08-31', '2024-02-29', 7],
    ['6m', '2026-03-31', '2025-09-30', 7],
    ['1y', '2024-02-29', '2023-02-28', 13],
    ['1y', '2025-02-28', '2024-02-28', 13]
  ]) {
    const timestamp = date => Date.parse(date + 'T23:59:59Z') / 1000;
    const months = archiveMonths(timestamp(end), period);
    assert.equal(months.length, count);
    assert.equal(months[0], end.slice(0, 7));
    assert.equal(months.at(-1), start.slice(0, 7));
    const first = { id: 'first', timestamp: timestamp(start) };
    const earlier = { id: 'earlier', timestamp: first.timestamp - 1 };
    assert.deepEqual(recentGames([earlier, first], timestamp(end), period), [
      first
    ]);
  }
});

test('rolling windows use exact timestamps, remove duplicate IDs and sort newest first', () => {
  for (const period of [30, 90]) {
    const cutoff = now - period * day;
    const games = [cutoff, cutoff - 1, now, now + 1, cutoff + 1].map(
      (timestamp, id) => ({
        id: String(id),
        timestamp
      })
    );
    assert.deepEqual(recentGames([...games, { ...games[0] }], now, period), [
      games[2],
      games[4],
      games[0]
    ]);
  }
});

const player = { username: 'rdefazio', rating: 1272 };
const opponent = { username: 'Chapaev136', rating: 1276 };
const loss = {
  uuid: 'nov14',
  url: 'https://www.chess.com/game/live/14',
  end_time: Date.UTC(2026, 10, 14, 17) / 1000,
  rated: true,
  rules: 'chess',
  time_class: 'rapid',
  time_control: '600+5',
  white: { ...player, result: 'checkmated' },
  black: { ...opponent, result: 'win' },
  opening: 'Englund Gambit',
  pgn: '24. Kf1 Qg2# 0-1'
};
const win = {
  ...loss,
  uuid: 'nov6',
  url: 'https://www.chess.com/game/live/6',
  end_time: loss.end_time - 8 * day,
  white: { ...opponent, result: 'resigned' },
  black: { ...player, result: 'win' }
};
const games = archiveGames(
  [win, loss, { ...win, rated: false }].map(compactGame),
  player.username,
  '2026-11',
  now
);

test('November Rapid fixture records one win each from opposite colors and no Blitz meetings', () => {
  assert.equal(games.length, 2);
  assert.equal(games[0].moves, 24);
  assert.equal(games[0].finish, 'Checkmate');
  assert.equal(games[0].color, 'white');
  assert.equal(games[0].outcome, 'loss');
  assert.equal(
    compareUrl(player.username, opponent.username, games[0].mode),
    '/compare?username=rdefazio&opponent=chapaev136&mode=rapid'
  );
  assert.deepEqual(headToHead(games, 'CHAPAEV136', rapid).counts, {
    win: 1,
    draw: 0,
    loss: 1
  });
  assert.equal(
    headToHead(games, 'chapaev136', 'chess_blitz').meetings.length,
    0
  );
  assert.deepEqual(recentGames(games, now, 30), [games[0]]);
});

test('exact opponents, draws and full record totals are independent of the three displayed games', () => {
  const draw = { ...games[1], id: 'draw', outcome: 'draw' };
  const more = { ...games[0], id: 'more', black: { username: 'chapaev136' } };
  const similar = {
    ...more,
    id: 'similar',
    black: { username: 'chapaev1360' }
  };
  const archive = [...games, draw, more, similar];
  const record = headToHead(archive, opponent.username, rapid);
  assert.deepEqual(record.counts, { win: 1, draw: 1, loss: 2 });
  assert.equal(record.meetings.length, 4);
  const html = renderToStaticMarkup(
    createElement(HeadToHeadResults, {
      first: { name: player.username },
      second: { name: opponent.username, rating: 1276 },
      mode: rapid,
      period: 90,
      archive: { games: archive }
    })
  );
  assert.match(html, /View All 4/);
  assert.equal(html.match(/Englund Gambit/g).length, 3);
  assert.match(html, /Both players need a current Rapid rating/);
  assert.doesNotMatch(html, / Pts</);
});

test('Compare title-cases results and game details while preserving usernames', () => {
  const meetings = [games[0], { ...games[1], opening: undefined, moves: 1 }];
  const html = renderToStaticMarkup(
    createElement(HeadToHeadResults, {
      first: { name: player.username, rating: player.rating },
      second: { name: opponent.username, rating: opponent.rating },
      mode: rapid,
      period: 90,
      archive: { games: meetings }
    })
  );
  const text = html.replace(/<[^>]+>/g, '');
  assert.match(text, /rdefazio Wins.*Chapaev136 Wins/);
  assert.match(text, /10 Games.*4\.9 Pts.*5\.1 Pts/);
  assert.match(text, /Englund Gambit.*Nov 14, 2026.*Chapaev136 Won.*24 Moves/);
  assert.match(text, /Standard Chess.*rdefazio Won.*1 Move(?!s)/);
});

test('Compare restores valid periods within a tab and defaults to 90 days', t => {
  const entries = new Map();
  globalThis.window = {
    sessionStorage: {
      getItem: key => entries.get(key) ?? null,
      setItem: (key, value) => entries.set(key, value)
    }
  };
  t.after(() => delete globalThis.window);
  assert.equal(readComparePeriod(), 90);

  for (const period of ['1y', 30, '6m', 90]) {
    rememberComparePeriod(period);
    assert.equal(readComparePeriod(), period);
  }

  assert.equal(entries.size, 1);
  entries.set(entries.keys().next().value, 'unknown');
  assert.equal(readComparePeriod(), 90);
  Object.defineProperty(window, 'sessionStorage', {
    get() {
      throw new Error('Storage blocked');
    }
  });
  assert.equal(readComparePeriod(), 90);
  assert.doesNotThrow(() => rememberComparePeriod('1y'));
});

test('empty head-to-head results offer Last Year only for shorter periods', () => {
  for (const [period, label] of [
    [30, 'Last 30 Days'],
    [90, 'Last 90 Days'],
    ['6m', 'Last 6 Months'],
    ['1y', 'Last Year']
  ]) {
    const html = renderToStaticMarkup(
      createElement(HeadToHeadResults, {
        first: { name: player.username },
        second: { name: opponent.username },
        mode: rapid,
        archive: { games: [] },
        period
      })
    );
    assert.equal(html.match(/<option /g).length, 4);
    assert.ok(html.includes('selected="">' + label + '</option>'));
    const text = html.replace(/<[^>]+>/g, '');
    assert.ok(
      text.includes(
        'No rated Rapid meetings in the ' + label.toLowerCase() + '.'
      )
    );
    assert.equal(text.includes('Check Last Year'), period !== '1y');
  }
});

test('Compare loads ratings and head-to-head results independently', () => {
  const render = (second, archive) =>
    renderToStaticMarkup(
      createElement(HeadToHeadResults, {
        first: { name: player.username, rating: player.rating },
        second: { name: opponent.username, ...second },
        mode: rapid,
        period: 90,
        archive
      })
    );
  const pendingRatings = render({ loading: true }, { games });
  assert.match(
    pendingRatings,
    /Loading ratings.*data-slot="skeleton".*Recent Meetings/
  );
  assert.doesNotMatch(
    pendingRatings,
    /Both players need|Loading head-to-head|Check Last Year/
  );
  const pendingGames = render({ rating: opponent.rating }, {});
  assert.match(
    pendingGames,
    /Loading head-to-head.*data-slot="skeleton".*Expected Score/
  );
  assert.doesNotMatch(pendingGames, /No rated|Loading ratings|Check Last Year/);
  const failed = render(
    { rating: opponent.rating },
    { error: 'Missing history' }
  );
  assert.match(failed, /Missing history.*Retry.*Expected Score/);
  assert.doesNotMatch(failed, /data-slot="skeleton"|Check Last Year/);
});

test('suggestions take four distinct opponents in encounter order across all modes', () => {
  const others = ['A', 'B', 'C', 'D'].map((username, i) => ({
    ...games[0],
    id: username,
    black: { username },
    mode: i % 2 ? 'chess_blitz' : 'chess_bullet'
  }));
  assert.deepEqual(recentOpponents([...games, ...others]), [
    games[0],
    ...others.slice(0, 3)
  ]);
  assert.deepEqual(
    recentOpponents([...games, ...others], 'chapaev136'),
    others
  );
});

test('forecast rounds complementary points and rejects missing or invalid ratings', () => {
  assert.deepEqual(calculateMatchForecast(1400, 1400), [5, 5]);
  assert.deepEqual(calculateMatchForecast(1470, 1400), [6, 4]);
  assert.deepEqual(calculateMatchForecast(1400, 1470), [4, 6]);
  assert.deepEqual(calculateMatchForecast(1272, 1276), [4.9, 5.1]);

  for (const rating of [null, undefined, Infinity, NaN, 0, -1, '1234']) {
    assert.equal(calculateMatchForecast(rating, 1400), null);
    assert.equal(calculateMatchForecast(1400, rating), null);
  }
});

test('in-flight and resolved profiles are reused, failed lookups can retry', async t => {
  let attempts = 0;
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, '/api/profile?username=example');

    if (++attempts === 1) return Response.json({}, { status: 400 });

    return Response.json({
      profile: {
        username: 'Example',
        url: 'https://www.chess.com/member/example'
      },
      stats: {
        calculatedStats: {
          bestRating: null,
          records: { wins: 0, losses: 0, draws: 0 }
        }
      },
      timestamp: now
    });
  });
  const lookup = loadTs(
    'src/features/compare/hooks/useCompareProfile.ts'
  ).createProfileLoader();
  await assert.rejects(lookup('example'));
  const second = lookup('example');
  assert.equal(lookup('example'), second);
  await second;
  assert.equal(lookup('example'), second);
  assert.equal(attempts, 2);
});

test('longer periods reuse prior months and evict least recently used months after 32', async t => {
  t.mock.method(Date, 'now', () => now * 1000);
  const calls = [];
  const spring = {
    ...games[0],
    id: 'spring',
    timestamp: Date.UTC(2026, 3, 3) / 1000
  };
  t.mock.method(globalThis, 'fetch', async url => {
    calls.push(url);
    const month = new URL(url, 'https://example.org').searchParams.get('month');

    return Response.json({ games: month === '2026-04' ? [spring] : [] });
  });
  const load = loadTs(
    'src/features/compare/hooks/useCompareArchive.ts'
  ).createArchiveLoader();
  const { signal } = new AbortController();

  for (const [period, total] of [
    [90, 4],
    [30, 4],
    ['6m', 7],
    ['1y', 13],
    ['6m', 13]
  ]) {
    const result = await load('example', period, signal);
    assert.deepEqual(result.games, period === '1y' ? [spring] : []);
    assert.equal(calls.length, total);
  }

  assert.deepEqual(
    calls,
    archiveMonths(now, '1y').map(
      month => '/api/history?username=example&month=' + month + '&v=2'
    )
  );
  await load('other', '1y', signal);
  await load('example', 90, signal);
  await load('third', '6m', signal);
  assert.equal(calls.length, 33);
  await load('example', 90, signal);
  assert.equal(calls.length, 33);
  await load('example', '1y', signal);
  assert.equal(calls.length, 34);
});

test('archive requests are serial, stop on failure and retry only missing months', async t => {
  const calls = [];
  const slots = [];
  let cursor, cleanup, deps;
  t.mock.method(Date, 'now', () => now * 1000);
  t.mock.method(globalThis, 'fetch', (url, { signal }) => {
    const { promise, resolve } = Promise.withResolvers();
    calls.push({ url, signal, resolve });

    return promise;
  });
  const { default: renderHook, createArchiveLoader } = loadTs(
    'src/features/compare/hooks/useCompareArchive.ts',
    {
      react: {
        useState(initial) {
          const index = cursor++;

          if (!(index in slots))
            slots[index] = typeof initial === 'function' ? initial() : initial;

          return [
            slots[index],
            value => {
              slots[index] =
                typeof value === 'function' ? value(slots[index]) : value;
            }
          ];
        },
        useEffect(fn, next) {
          if (deps && deps.every((item, index) => item === next[index])) return;

          cleanup?.();
          deps = next;
          cleanup = fn();
        }
      }
    }
  );
  const load = createArchiveLoader();
  t.after(() => cleanup?.());

  function render(period = 90, username = 'example') {
    cursor = 0;

    return renderHook(username, period, load);
  }

  const tick = () => new Promise(resolve => setImmediate(resolve));
  const empty = () => Response.json({ games: [] });
  render();
  await tick();

  for (let i = 0; i < 4; i++) {
    assert.equal(calls.length, i + 1);
    calls[i].resolve(i === 1 ? Response.json({ games }) : empty());
    await tick();
  }

  assert.deepEqual(render().games, games);
  assert.equal(render('1y').games, undefined);
  await tick();
  calls[4].resolve(Response.json({ error: 'Unavailable' }, { status: 502 }));
  await tick();
  assert.equal(calls.length, 5);
  const partial = render('1y');
  assert.equal(partial.games, undefined);
  assert.match(partial.error, /2026-08/);
  partial.retry();
  assert.equal(render('1y').error, undefined);
  await tick();
  assert.equal(calls.length, 6);
  assert.equal(calls[5].url, calls[4].url);
  calls[5].resolve(empty());
  await tick();
  assert.equal(calls.length, 7);
  render(30);
  assert.ok(calls[6].signal.aborted);
  calls[6].resolve(empty());
  await tick();
  assert.deepEqual(render(30).games, [games[0]]);
  assert.equal(render(90, 'other').games, undefined);
  await tick();
  render();
  assert.ok(calls[7].signal.aborted);
  calls[7].resolve(empty());
  await tick();
  assert.deepEqual(render().games, games);
  assert.equal(calls.length, 8);
});

const { default: PlayerStats } = loadTs(
  'src/features/compare/components/PlayerStats.tsx'
);
const renderStats = (first, second, mode = rapid) =>
  renderToStaticMarkup(createElement(PlayerStats, { first, second, mode }));

test('ratings highlight the selected mode and lifetime records follow it', () => {
  const game = (rating, win, loss, draw) => ({
    last: { rating },
    record: { win, loss, draw }
  });
  const first = {
    name: 'Left',
    stats: {
      chess_rapid: game(1842, 1000, 300, 100),
      chess_blitz: game(1653, 200, 200, 10),
      chess_bullet: game(1498, 110, 515, 65)
    }
  };
  const second = { name: 'Right', stats: { chess_rapid: game(1764, 2, 1, 0) } };
  const cells = html =>
    [...html.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map(m => m[1]);
  const html = renderStats(first, second);
  assert.match(html, /Lifetime · Rapid/);
  assert.deepEqual(cells(html), [
    '1,842',
    '1,764',
    '1,653',
    'Unrated',
    '1,498',
    'Unrated',
    '1,000',
    '2',
    '300',
    '1',
    '100',
    '0',
    '71.4%',
    '66.7%'
  ]);
  const blitz = renderStats(first, second, 'chess_blitz');
  assert.match(blitz, /<tr aria-current="true"[^>]*><td[^>]*>1,653/);
  assert.match(blitz, /Lifetime · Blitz/);
  assert.deepEqual(cells(blitz).slice(6), [
    '200',
    '0',
    '200',
    '0',
    '10',
    '0',
    '48.8%',
    '—'
  ]);
  const bullet = renderStats(first, second, 'chess_bullet');
  assert.match(bullet, /Lifetime · Bullet/);
  assert.deepEqual(cells(bullet).slice(6), [
    '110',
    '0',
    '515',
    '0',
    '65',
    '0',
    '15.9%',
    '—'
  ]);
});

test('empty, pending and failed profiles do not show a fabricated win rate', () => {
  const empty = { name: 'New', stats: {} };
  const loading = renderStats(empty, { name: 'Pending', loading: true });
  assert.equal(loading.match(/data-slot="skeleton"/g).length, 7);
  const failed = renderStats(empty, { name: 'Missing', error: true });
  assert.equal(failed.match(/>—<\/td>/g).length, 8);
  assert.equal(failed.match(/>0<\/td>/g).length, 3);
});
