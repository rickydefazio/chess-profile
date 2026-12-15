# Feature To-Do

## Low-Hanging Fruit

### Overview (`/`)

- [ ] **Member since** — Show `profile.joined` next to "Last online" in `ProfileHeader.tsx` (e.g. `CalendarDays` icon + `DateTime.fromSeconds(joined).toFormat('LLL yyyy')`).
- [ ] **Top current rating in "All" mode** — Display `stats.calculatedStats.bestRating` (already computed in `calculateStats.ts`, never shown) as a third metric, e.g. "Top Rating: 1,642 Blitz". Note: it uses `last.rating`, so it's the best *current* rating, not a career peak.
- [ ] **Persist mode and period in the URL** — Replace the `useState` in `ProfileCard.tsx` with query params (e.g. `/?username=x&mode=blitz&period=30`) so refreshes and **Copy link** keep the view. Follow the `compareUrl` pattern from Compare.
- [ ] **Per-page `<title>`** — Add a `<Head>` title to each page (e.g. "rdefazio · History | Chess Profile"). `SectionPlaceholder.tsx` already shows the pattern.

### History (`/history`)

- [ ] **"Today" / current month button** — Jump back to the current month, shown only when `month < current`.
- [ ] **Month in the URL** — Sync the viewed month (and optionally the mode filter) to the query string, e.g. `?month=2026-09`.

### Compare (`/compare`)

- [ ] **Swap sides button** — `navigate({ username: opponent, opponent: username, mode })`.
- [ ] **Copy link button** — Generalize `CopyProfileLinkButton` to accept a URL and reuse it here.

## Small to Medium Features

### Overview (`/`)

- [ ] **Career peak rating per mode** — Add Chess.com's `best: { rating, date, game }` to the `GameMode` type, confirm `/api/profile` keeps it in Firestore, and show "Peak 1,720 · Mar 2024" under Rating.
- [ ] **Chart high/low markers** — Add Recharts `ReferenceDot`s at the max and min rating in `RatingChart.tsx` for the selected period.
- [ ] **Recently viewed players** — Store the last 5 searched usernames in `localStorage` and show them as chips under the search box on empty Overview and History screens.

### History (`/history`)

- [ ] **Monthly summary strip** — Net rating change per mode, most-played opponent, and most common opening, calculated client-side in `utils/history.ts`.
- [ ] **Color filter (White / Black)** — Add to `Filters` and `selectGames` using `game.color`; cover it in `tests/history.test.mjs`.
- [ ] **Streak markers** — Flag win/loss streaks in daily headers (e.g. "5-game win streak").

### Compare (`/compare`)

- [ ] **Side-by-side stats table** — Ratings in all three modes, lifetime W/L/D, and win rate for both players, using data `useCompareProfile` already fetches.
- [ ] **Rating chart overlay** — Plot both players' rating history for the selected mode on one chart. Requires fetching performance data for both players and adapting `RatingChart`.
- [ ] **Longer head-to-head window** — Add 6-month and 1-year periods. `useCompareArchive` would need more monthly archives, so watch Chess.com rate limits and the 32-entry archive cache.
