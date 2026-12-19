# Feature To-Do

## Overview (`/`)

## History (`/history`)

## Compare (`/compare`)

- [ ] **S · Copy link button** — Reuse the existing `href` prop with `compareUrl`. Rename `CopyProfileLinkButton` to `CopyLinkButton` and make the clipboard announcement work for either page.
- [ ] **M · Rating chart overlay** — Plot both players' rating history for the selected mode on one chart. Requires fetching performance data for both players and adapting `RatingChart`.

## Engineering roadmap

Effort estimates include tests. **S** is a focused change and **M** spans several modules. Verify each change with `npm test`, `npm run typecheck` and `npm run lint`.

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
- [ ] **S · Evaluate shared fetching** — Compare existing hooks with SWR or TanStack Query for deduplication, retries and revalidation. Adopt a library only if it simplifies the remaining client logic.

### 6. Project structure

- [ ] **M · Group by feature** — Move Overview, History and Compare components, hooks, filters and routing into `src/features/<feature>` incrementally. Keep Next.js pages thin and update test imports.
- [ ] **M · Separate shared code** — Move pure chess rules to `src/domain`, external clients and persistence to `src/server`, and browser requests and storage to `src/lib`. Share game eligibility rules across all three archive consumers.
- [ ] **S · Remove cross-feature UI imports** — Extract `GameScorecard`, time-control formatting and outcome colors from History for Compare. Keep the scorecard usable in both features.

### 7. Component responsibilities

- [ ] **M · Split ProfileCard** — Extract Overview URL/filter state, game metrics, puzzle metrics and rating history states. Move chart series and marker preparation out of `RatingChart`.
- [ ] **M · Simplify History** — Extract archive view, filters and calendar controls from `history.tsx` and `Activity.tsx`. Preserve pagination resets, date selection and keyboard focus.
- [ ] **M · Simplify Compare** — Extract the player editor and selection logic from `Matchup.tsx`. Preserve duplicate detection, retry, focus restoration and period preferences.
- [ ] **S · Name UI by purpose** — Rename generic components such as `Performance`, `Activity` and `Results` to `PerformanceBreakdown`, `ActivityCalendar` and `HeadToHeadResults` as they move.

### 8. Tests

- [ ] **M · Modernize unit and component tests** — Pilot Vitest and React Testing Library on one hook. Replace the custom TypeScript loader and simulated React hooks incrementally while retaining existing assertions.
- [ ] **M · Cover browser workflows** — Add Playwright tests for search, shared links, navigation, filter changes, retries and Compare using deterministic API fixtures.

### 9. Measure frontend performance

- [ ] **S · Establish baselines** — Measure cold and warm request counts, time to profile and chart, and bundle contributions from Luxon, Recharts and shared UI dependencies.
- [ ] **M · Optimize measured bottlenecks** — Profile rating timelines and History filtering before memoizing. Evaluate loading saved historical ratings only on All Time and compare results against the baseline.
