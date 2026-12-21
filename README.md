# Chess Profile

A modern web application for viewing and analyzing Chess.com player statistics with an elegant UI and efficient caching system.

## Overview

Chess Profile is a Next.js application that allows users to search for Chess.com players and view their statistics in a beautifully designed interface. The application provides detailed insights into a player's performance, including:

- Current and peak ratings for the selected format
- Win/loss/draw statistics
- Current win streak for the selected format
- Visual representation of performance metrics

## Architecture

The application follows a clean, layered architecture:

- **Client**: React components that handle the user interface and interactions
- **Database**: Firebase Firestore to store player data
- **Internal API**: Next.js API routes validate requests, process Chess.com data and manage caching
- **External API**: Chess.com's public API for player data

## Key Features

- **Real-time statistics**: Fetch the latest player data from Chess.com
- **Data Storage**: Firebase Firestore to store player data
- **Responsive design**: Beautiful UI that works on desktop and mobile
- **Error handling**: Graceful handling of API failures with retry mechanisms
- **Win streak calculation**: Specialized algorithm to determine current win streaks

## Technologies Used

- **Frontend**: React, TypeScript, Tailwind CSS v4, shadcn/ui, Radix UI
- **Backend**: Next.js API Routes
- **Database**: Firebase Firestore
- **Data Fetching**: Fetch API with retry mechanism
- **Date/Time Handling**: Luxon
- **Deployment**: Vercel (or your deployment platform)

## Usage

### Overview

1. Enter a valid Chess.com username in the search box
2. View detailed statistics about the player
3. Choose All, Rapid, Blitz, Bullet, or Puzzles
4. For games, choose All time, Last 7 days, Last 30 days, Last 90 days, or Last year

A new search opens the format with the highest current rating, or All if
the player has no rating. The overview starts on Last Year (365 days) and
switches to All Time if that selection has no rated games in the past year.
Shared links with filters keep their selection.

**Puzzles** shows the player's peak puzzle rating and its date in UTC,
plus the best Puzzle Rush score and the number of puzzles attempted in
that run. A dash means Chess.com hasn't reported that stat. These records
are independent of the game filters.

The All option combines Rapid, Blitz, and Bullet. All time uses lifetime profile
statistics. The other options count completed, rated standard chess games
over the last 7, 30, 90, or 365 days.

Overview requests the profile and game results in parallel. Profile details,
ratings and All Time records appear as soon as the profile arrives. The win
streak has its own loading indicator until recent games are ready.
Opening Puzzles directly skips game requests until you choose a game format.
The first time you open an all-time chart, it
may need to fetch missing years from Chess.com. The chart waits for the
full range before drawing. Switching formats reuses the loaded ratings.

Both filters apply to Games, Win rate, and the Performance breakdown.
Games shows the daily average over the full period, including inactive days.
For **All Time**, the average uses the time from account creation to the
profile update, with a minimum of one day. Win Rate shows the win count
and divides wins by all games, including draws. Zero wins in games played
shows 0.0%, while zero games shows a dash.

The Performance bar shows the share of wins, draws, and losses.
In **All** view, **Peak Rating** shows the highest peak Chess.com reports
across Rapid, Blitz, and Bullet, along with the format and month.
**Top Format** shows the format with the highest current rating and its
rating. Both stay the same when you change the time period.

Choose an individual format to see your current rating and win streak.
When available, the Rating card also shows the highest rating Chess.com
recorded after a win and the month you reached it. The date filter leaves
both ratings and the streak unchanged. The streak counts consecutive
rated wins in that format in the last 90 days. For an active streak, the
card shows the UTC date of the first win counted. A loss or draw in the
same format ends the streak.

### History

Open **History** from Overview to keep the selected player, or visit
`/history` and search for a Chess.com username. You can also link directly
to a player with `/history?username=example`. Select the username at the top
to switch players.

History opens on the current UTC month and lists completed, rated standard
Rapid, Blitz, and Bullet games, newest first. Use the calendar arrows to
change months or choose **This Month** to return to the current month. On phones,
tap the date above the filters to open the calendar.

- Choose a format or enter part of an opponent’s name to update the calendar,
  breakdown, and game list. Brighter dates indicate more games.
- Select a day to see its results. Select it again or choose **Full month**
  to clear the date. The result filter changes only the list. For example,
  choosing **Wins** on a day with two wins in four games still shows a 50% win rate.
- Browse six games per page. Each row shows the opponent, the result from
  the selected player’s perspective, and that player’s rating in a badge
  when available.
- Expand a game to see White on the left and Black on the right. A win as
  Black reads **0–1**. The scorecard includes the opening, move count, and
  **Review Game on Chess.com** link when available.
- Choose **Compare with** the opponent (**Compare Players** on phones) to
  open both players in that game's format. The viewed player stays on the
  left even if they played Black.

### Compare

Open **Compare** and select a Chess.com username for each side. You can
also pick a recent opponent. Select either name to edit it. Press Enter to
confirm or Escape to cancel. Share the address to open the same players
and format, for example
`/compare?username=rdefazio&opponent=chapaev136&mode=rapid`.

- Opening **Compare** from Overview or History puts the current player on
  the left. Choose **New comparison** or select the **Compare** tab again
  to clear both players and return to Rapid.
- Choose Rapid, Blitz, or Bullet. **Head-to-head** and **Recent meetings**
  count completed, rated standard games in the last 90 days by default.
  Choose 30 days, 6 months, or a year to change the window. If there are
  no meetings in a shorter period, select **Check Last Year** to expand it.
  Compare remembers your choice across comparisons and reloads in the
  same tab until the session ends. Months and
  years count back from the same time in UTC, using the last day of the
  month when needed. Expand a meeting for the White–Black score and ratings
  at the time.
- **Match forecast** estimates points over ten games from current ratings
  in the selected format. Each win earns one point and each draw earns half.
  This Elo-style approximation uses a different model from Chess.com's
  Glicko ratings. It cannot predict a win count, a single-game win
  probability, or statistical significance. The period only affects game
  history. If either rating is unavailable, meetings are still shown.

## Development

Use Node.js 26 and run `npm ci` to install the locked dependencies.
Run `npm run dev` for local development and `npm run build` for a production
build with Webpack.

The player APIs are public. Development and production builds no longer
require a browser API key.

To enable the Firestore cache, configure `FIREBASE_PROJECT_ID`,
`FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` on the server. Cache
failures are logged and fresh Chess.com data can still be returned.

- `npm test` runs all tests once with Vitest. Pass a filename or filter after
  `--` to run a subset, for example `npm test -- requestPolicy`.
- `npm run lint` runs ESLint 10 with the Next.js flat config.
- `npm run typecheck` runs TypeScript 7. ESLint uses the TypeScript 6 compiler
  API through the `typescript` package alias.
  On a fresh checkout, run `npx next typegen` once before typechecking to
  generate Next.js declarations for static image imports.

### Adding tests

Use `.test.ts` or `.test.tsx` under `tests/` for Vitest. Group tests by the
area of `src/` they cover. Keep feature hooks and components together under
`tests/features/<feature>/`. Shared utilities live in `tests/helpers/` and
sample data in `tests/fixtures/`. Import source modules
directly with the project's `@/` alias. Hook tests use React Testing Library's
`renderHook` in jsdom. Use `render` to exercise a component through its controls.
The shared setup unmounts React trees after each test. Vitest restores spies and
stubbed globals between tests.

[The archive hook tests](tests/features/history/useGameArchive.test.ts) show how to rerender
with new props and use [deferredFetch](tests/helpers/deferredFetch.ts) to deliver
responses out of order. Run them alone with `npm test -- useGameArchive`.
The [History page tests](tests/pages/historyPage.test.tsx) show how to supply archive
data and use the calendar and filter controls to check the rendered results.

Use `// @vitest-environment node` for server tests. The [server helpers](tests/helpers/server.ts)
reset the module cache, archive cache, request queue and rate limits before
each test. Import stateful services and API routes inside the test or a
`beforeEach` hook so they pick up the fresh state. The [request policy tests](tests/server/requestPolicy.test.ts)
show how to exercise separate routes that share a warm server.

## API behavior

All three routes accept GET and require one username. The server normalizes
case and whitespace before validating the name. History requires a UTC
`month` in `YYYY-MM` format. Performance accepts either `since` for the
account's join month or `before` for a historical page. Future months are
invalid, and `before` must fall at or before the rolling year's cutoff month.
Overview uses `saved=1` without either month to request recent results and
saved rating pages together. If the Chess.com archive index shows no games
before the rolling window's first month, Overview skips saved years and
historical requests. Otherwise the join month determines which missing
years to fetch for All Time charts. An unavailable index or a cached summary
without this information falls back to checking saved pages.

Errors return `{ code, message }` with `Cache-Control: no-store`. Clients can
use the code for logic and the message for display.

| HTTP status | Code                                |
| ----------- | ----------------------------------- |
| 400         | `INVALID_USERNAME`, `INVALID_MONTH` |
| 404         | `PLAYER_NOT_FOUND`                  |
| 405         | `METHOD_NOT_ALLOWED`                |
| 429         | `RATE_LIMITED`                      |
| 502         | `UPSTREAM_ERROR`                    |
| 504         | `UPSTREAM_TIMEOUT`                  |

The profile route only fetches identity and lifetime stats. The performance
route computes `winStreaks` from the same verified games as the rolling
records. A failed month leaves the profile available. Overview shows a retry
option if it cannot verify the full period.

### Request limits

Each warm server process shares the following limits across the three routes.

- Each client IP gets 60 API requests and 360 Chess.com attempts per fixed
  one-minute window. Retries count. Shared work charges only the initiating
  request. The server keeps at most 4,096 active IP windows.
- One lookup can make up to 80 attempts. Profile lookups have a seven-second
  upstream deadline, initial performance lookups have 18 seconds and History
  or recovery lookups have 52 seconds. Next.js allows 15 seconds for the
  profile function and 60 for archive functions. Each Firestore operation
  waits up to 1.5 seconds before falling back.
- Each Chess.com request has seven seconds for queueing, reading the body
  and up to two retries.
  Network failures and 429s share exponential backoff. A 429 with a
  `Retry-After` header stops retries immediately.
- The server permits two active Chess.com requests and 32 queued requests.
  Exceeded limits return 429 with `Retry-After` in seconds.
- Lookups with 12 or more attempts, five seconds of elapsed time or an
  upstream 429 log the route, attempt count, duration and response status.

On Vercel, the limiter reads [`x-vercel-forwarded-for`](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for).
Elsewhere it uses the socket address, so clients behind the same proxy
share a budget. Counters reset on cold starts. A deployment-wide quota
would require enforcement at the edge or a shared data store.

## Code Structure

- `/src/pages` exposes the Next.js page and API routes.
- `/src/features/{overview,history,compare}` owns each page's components, hooks, filters and routing.
- `/src/components` and `/src/hooks` hold UI and hooks used across pages.
- `/src/domain` holds game eligibility, ratings, statistics, streaks and username rules.
- `/src/server` contains request policy, Chess.com access, caches and services for the three APIs.
- `/src/lib` holds browser requests, storage, shared response validation and link helpers.
- `/src/types` separates Chess.com payloads, domain models, API responses and Firestore documents.
- `/src/domain/modes.ts` defines the supported formats, labels and URL slugs.
  Mode IDs and their order also determine how rating ties are resolved.

The profile API and Firestore keep their existing field names. The browser
maps profile and puzzle fields to camelCase after validating the response.
The server converts Chess.com game fields when it compacts each verified
month, before History, ratings and streaks read the games.

## Archive recovery

On a cache miss, performance reads the player's archive index once and
skips closed months without games. It checks the current UTC month directly
in case the index has not caught up. If the index is unavailable or malformed,
it checks each month directly. A rate limit stops the lookup.

Overview retries a 502, 503 or 504 once in a separate request with
`recover=1`. This retries the monthly JSON before attempting a PGN export.
History can use recovery directly. Recovery matches live game IDs against
opponent archives to verify rated status, game type and results. It checks
up to 50 distinct opponents serially within 45 seconds. Only complete results
enter the cache. Verified months can be reused during retries.

For an older All Time rating page, Chess.com may list a month but return
HTTP 200 with an empty games array and HTTP 200 with an empty PGN export.
On retry, the chart uses the other months in that year. The server leaves
the disputed month out of its shared cache, skips the Firestore write for
that year and sends `Cache-Control: no-store` so the next visit checks again.
Recent records and streaks still require a complete lookup.

## Performance Optimizations

- Firestore caches profiles and recent summaries for one hour. Completed
  years of daily ratings are stored under `performance/{username}/history`
  and reused as the rolling window advances.
- The browser can reuse recent results and the list of saved rating pages
  for the remaining lifetime of the summary. Failed reads of saved pages
  and incomplete `since` responses bypass the browser cache.
- Streaks, performance and History share active and completed months per
  process. The cache holds up to 32 months and 12 MiB of compact game data.
  Current UTC months expire after five minutes and older months after
  24 hours. History sends only the remaining lifetime to the browser.
  Missing players, failed lookups and oversized entries stay out of the cache.
- Performance processes one month at a time. It keeps individual ratings for
  seven days and the last rating per UTC day for older games. The archive
  loader extracts openings and move counts before releasing raw PGNs.
- Compare loads the first player's archives one month at a time, newest
  first. It reuses up to 32 months per page visit and loads older months
  on demand. A full year spans 13 monthly archives.

### Archive benchmark

A local Node 26 replay used Hikaru's January 2025 public archive (487 games)
with timestamps shifted across 13 months, bypassing Firestore and network
latency. Sampling heap after forced GC at each monthly JSON read showed
about 26 MiB of additional live heap before Phase 2 and under 3 MiB after.
The compact cache used about 2.3 MiB of additional buffer storage. The first
pass read 13 archives in both versions. A repeat pass went from 13 reads to
zero. Extracting game details up front increased local cold processing time
from roughly 50 ms to 100 ms. These figures describe this replay only.

## License

© 2023–2026 Ricky DeFazio. [All rights reserved](LICENSE).

Prospective employers are welcome to review the source on GitHub. Please
avoid forking or cloning this repository and ask for written permission
before reusing my code.

## Author

[Ricky DeFazio](https://rickydefazio.github.io/)

---

Feel free to reach out with any questions or improvements!
