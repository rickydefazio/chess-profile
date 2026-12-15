# Feature To-Do

Level of effort (LOE): Low, Medium, or High.

## Overview (`/`)

- [x] **Member since** (LOE: Low) — Show `profile.joined` next to "Last online" in `ProfileHeader.tsx` (e.g. `CalendarDays` icon + `DateTime.fromSeconds(joined).toFormat('LLL yyyy')`).
- [x] **Top current rating in "All" mode** (LOE: Low) — Display `stats.calculatedStats.bestRating` (already computed in `calculateStats.ts`, never shown) as a third metric, e.g. "Top Rating: 1,642 Blitz". Note: it uses `last.rating`, so it's the best *current* rating, not a career peak.
- [x] **Persist mode and period in the URL** (LOE: Low) — Replace the `useState` in `ProfileCard.tsx` with query params (e.g. `/?username=x&mode=blitz&period=30`) so refreshes and **Copy link** keep the view. Follow the `compareUrl` pattern from Compare.
- [x] **Per-page `<title>`** (LOE: Low) — Add a `<Head>` title to each page (e.g. "rdefazio · History | Chess Profile"). `SectionPlaceholder.tsx` already shows the pattern.
- [ ] **Chart high/low markers** (LOE: Low) — Add Recharts `ReferenceDot`s at the max and min rating in `RatingChart.tsx` for the selected period.
- [ ] **Career peak rating per mode** (LOE: Medium) — Add Chess.com's `best: { rating, date, game }` to the `GameMode` type, confirm `/api/profile` keeps it in Firestore, and show "Peak 1,720 · Mar 2024" under Rating.
- [ ] **Recently viewed players** (LOE: Medium) — Store the last 5 searched usernames in `localStorage` and show them as chips under the search box on empty Overview and History screens.

## History (`/history`)

- [ ] **"Today" / current month button** (LOE: Low) — Jump back to the current month, shown only when `month < current`.
- [ ] **Month in the URL** (LOE: Low) — Sync the viewed month (and optionally the mode filter) to the query string, e.g. `?month=2026-09`.
- [ ] **Color filter (White / Black)** (LOE: Low) — Add to `Filters` and `selectGames` using `game.color`; cover it in `tests/history.test.mjs`.
- [ ] **Monthly summary strip** (LOE: Medium) — Net rating change per mode, most-played opponent, and most common opening, calculated client-side in `utils/history.ts`.
- [ ] **Streak markers** (LOE: Medium) — Flag win/loss streaks in daily headers (e.g. "5-game win streak").

## Compare (`/compare`)

- [ ] **Swap sides button** (LOE: Low) — `navigate({ username: opponent, opponent: username, mode })`.
- [ ] **Copy link button** (LOE: Low) — Generalize `CopyProfileLinkButton` to accept a URL and reuse it here.
- [ ] **Side-by-side stats table** (LOE: Medium) — Ratings in all three modes, lifetime W/L/D, and win rate for both players, using data `useCompareProfile` already fetches.
- [ ] **Longer head-to-head window** (LOE: Medium) — Add 6-month and 1-year periods. `useCompareArchive` would need more monthly archives, so watch Chess.com rate limits and the 32-entry archive cache.
- [ ] **Rating chart overlay** (LOE: High) — Plot both players' rating history for the selected mode on one chart. Requires fetching performance data for both players and adapting `RatingChart`.
