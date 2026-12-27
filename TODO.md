# Feature To-Do

Feature estimates cover AI-assisted implementation, testing and verification of the first version described. They assume the current Chess.com integration and minimal design revisions. Each size uses the upper end of the estimate.

| LOE | Estimated time |
| --- | --- |
| XS | Under 15 minutes |
| S | 15–30 minutes |
| M | 30–60 minutes |
| L | 1–2 hours |
| XL | 2–4 hours |
| XXL | 4+ hours |

## Overview (`/`)

- [ ] **S · 10–20 min · Distance to peak** — In each rated format, show how many points separate the current rating from the recorded peak. Celebrate a tie and hide the gap if either rating is missing.
- [ ] **M · 30–60 min · White vs. Black** — Split the selected period’s record by color. Show games and points per game (one for a win, half for a draw). Start with the rolling periods so lifetime views don’t need a full archive scan.
- [ ] **M · 30–60 min · Where did the points go?** — Break down losses by checkmate, resignation, timeout and other finishes. Show counts alongside percentages so a single timeout never looks like a pattern.
- [ ] **L · 45–90 min · Rating milestones** — Mark the first daily close above each 100-point threshold in the visible chart range. Link each marker to that day in History.

## History (`/history`)

- [ ] **S · 15–30 min · Find similar games** — Tap an opening on a scorecard to filter the loaded month to that opening. Keep the format filter and offer a one-click reset for the opening.
- [ ] **S · 15–30 min · Biggest upset** — Highlight the win against the largest positive opponent rating gap in the filtered games. Open its scorecard and skip games missing either rating.
- [ ] **L · 45–90 min · Opening report** — Group the month’s games by opening and color, sorted by games played. Show the record for each group and let players drill into the games behind it.
- [ ] **L · 45–90 min · Review queue** — Bookmark games with a short private note, then revisit them across months. Store notes in this browser and keep them out of shared links.

## Compare (`/compare`)

- [ ] **XS · 5–10 min · Copy link button** — Reuse the existing `href` prop with `compareUrl`. Use the shared `CopyLinkButton` on Compare.
- [ ] **L · 45–90 min · Rating chart overlay** — Plot both players' rating history for the selected mode on one chart. Requires fetching performance data for both players and adapting `RatingChart`.
- [ ] **M · 30–60 min · Rivalry timeline** — Plot the running score difference across meetings in the selected period. Mark lead changes and let players open the game that swung the lead.
- [ ] **L · 45–90 min · Common opponents** — Find opponents both players faced in the past 90 days in the selected format. Show both records side by side, sorted by the smaller of the two game counts.

## Experiments

- [ ] **L · 45–90 min · One more game?** — Group games ending within 30 minutes of each other into sessions. Compare how players score in games 1–3 and 4–6 of the same six-plus-game sessions. Show the session count and keep formats separate.
- [ ] **M · 30–60 min · Race your past self** — Compare the last 20 games with the previous 20 in one format. Start both lines at zero and plot cumulative points by game number. Reveal the games where the two runs diverged most.
- [ ] **XL · 2–4 hours · Guess my move** — Turn five games from the selected month into a quiz. Replay each PGN to a random position, ask what the player actually played, then reveal the next move and game link. Skip incomplete scores and leave engine evaluation out of the quiz.
- [ ] **XXL · 3–6 hours · Opening time machine** — Build a move tree from a month of PGNs. Let players step through their usual first ten moves, see how often they chose each branch and explore the games where they tried something different.

## Engineering roadmap

Roadmap sizes retain their original estimates. S means up to 1 day and M means 2–4 days.

Verify each change with `npm test`, `npm run typecheck` and `npm run lint`.

### 1. API validation and reliability

- [x] **S · Validate requests** — Share GET, username and UTC archive month checks across the three API routes. Reject invalid input before cache or Chess.com access.
- [x] **S · Standardize errors** — Return uncached `{ code, message }` errors. Distinguish missing players, rate limits, timeouts and upstream failures. Update browser consumers.
- [x] **S · Make Firestore optional at runtime** — Serve fresh profiles through cache initialization, read and write failures. Refresh stale or malformed entries and skip incomplete streak results.

### 2. Chess.com requests and caching

- [x] **M · Protect public endpoints** — Replace reliance on the browser-visible `NEXT_PUBLIC_API_KEY` with server-side rate limits and request budgets. Monitor expensive lookups and test 429 handling.
- [x] **M · Share request policy** — Consolidate URL construction, retries, deadlines and concurrency limits for profiles, stats and archives. Preserve `monthlyArchive.ts` recovery and its verification limits.
- [x] **M · Reuse completed months** — Extend existing in-flight sharing to sequential streak, performance and History reads. Bound memory and TTLs, skip failures and test upstream request counts for cold and warm visits.
- [x] **M · Process archives incrementally** — Benchmark a high-volume player. If memory warrants it, aggregate each month and release raw PGNs while preserving rolling cutoffs, daily ratings and streaks.

### 3. Profile and performance loading

- [x] **M · Decouple streaks from profiles** — Serve identity, ratings and lifetime records without fetching archives for Compare. Derive streaks alongside performance from the same games and version affected caches.
- [x] **M · Shorten Overview loading** — Start independent requests as early as possible, show profile details before archive results and keep a separate streak loading state. Preserve automatic filters and shared URLs.
- [x] **S · Skip Puzzles archive requests** — Disable performance fetching on direct Puzzles visits. Test switching back to a game mode and reusing prior data.

### 4. Types and naming

- [x] **S · Centralize game modes** — Derive the mode union, labels, URL slugs and guards from one definition. Keep icons in the UI and test all supported formats.
- [x] **M · Separate data models** — Split `types.ts` into Chess.com payloads, domain types, API responses and Firestore documents. Validate external data at runtime and map snake_case fields at the boundary.
- [x] **S · Clarify type names** — Use `PlayerProfile`, `PlayerStats`, `GameModeStats`, `GameMode`, `GameRecord` and `WinStreak` to distinguish data from identifiers and avoid shadowing TypeScript's `Record`.
- [x] **S · Clarify function names** — Distinguish current and peak ratings, normalization and parsing, fetching and calculation. Start with `getBestRating`, `getPeakRating`, `cleanUsername`, `handle`, `selection`, `formatGameTypes` and `withinTimeFrame`.

### 5. React data ownership

- [x] **M · Extract usePlayerProfile** — Move loading and retry logic out of `Search.tsx`. Use an idle/loading/success/error union, preserve cancellation and Compare lookup reuse, and test rapid player changes.

### 6. Project structure

- [x] **M · Group by feature** — Move Overview, History and Compare components, hooks, filters and routing into `src/features/<feature>` incrementally. Keep Next.js pages thin and update test imports.
- [x] **M · Separate shared code** — Move pure chess rules to `src/domain`, external clients and persistence to `src/server`, and browser requests and storage to `src/lib`. Share game eligibility rules across all three archive consumers.
- [x] **S · Remove cross-feature UI imports** — Extract `GameScorecard`, time-control formatting and outcome colors from History for Compare. Keep the scorecard usable in both features.

### 7. Component responsibilities

- [x] **M · Split PlayerOverview** — Extract Overview URL/filter state, game metrics, puzzle metrics and rating history states. Move chart series and marker preparation out of `RatingChart`.
- [x] **M · Simplify History** — Extract archive view, filters and calendar controls from `HistoryPage.tsx` and `ActivityCalendar.tsx`. Preserve pagination resets, date selection and keyboard focus.
- [x] **M · Simplify Compare** — Extract the player editor and selection logic from `Matchup.tsx`. Preserve duplicate detection, retry, focus restoration and period preferences.
- [x] **S · Name UI by purpose** — Rename generic components such as `Performance`, `Activity` and `Results` to `PerformanceBreakdown`, `ActivityCalendar` and `HeadToHeadResults` as they move.

### 8. Tests

- [x] **M · Modernize unit and component tests** — Pilot Vitest and React Testing Library on one hook. Replace the custom TypeScript loader and simulated React hooks incrementally while retaining existing assertions.
- [ ] **M · Cover browser workflows** — Add Playwright tests for search, shared links, navigation, filter changes, retries and Compare using deterministic API fixtures.

### 9. Measure frontend performance

- [ ] **S · Establish baselines** — Measure cold and warm request counts, time to profile and chart, and bundle contributions from Luxon, Recharts and shared UI dependencies.
- [ ] **M · Optimize measured bottlenecks** — Profile rating timelines and History filtering before memoizing. Evaluate loading saved historical ratings only on All Time and compare results against the baseline.
