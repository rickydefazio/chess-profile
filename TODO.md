# Feature To-Do

## Overview (`/`)

## History (`/history`)

- [ ] **"Today" / current month button** — Jump back to the current month, shown only when `month < current`.
- [ ] **Month in the URL** — Sync the viewed month (and optionally the mode filter) to the query string, e.g. `?month=2026-09`.
- [ ] **Color filter (White / Black)** — Add to `Filters` and `selectGames` using `game.color`; cover it in `tests/history.test.mjs`.
- [ ] **Monthly summary strip** — Net rating change per mode, most-played opponent, and most common opening, calculated client-side in `utils/history.ts`.
- [ ] **Streak markers** — Flag win/loss streaks in daily headers (e.g. "5-game win streak").

## Compare (`/compare`)

- [ ] **Swap sides button** — `navigate({ username: opponent, opponent: username, mode })`.
- [ ] **Copy link button** — Generalize `CopyProfileLinkButton` to accept a URL and reuse it here.
- [ ] **Side-by-side stats table** — Ratings in all three modes, lifetime W/L/D, and win rate for both players, using data `useCompareProfile` already fetches.
- [ ] **Longer head-to-head window** — Add 6-month and 1-year periods. `useCompareArchive` would need more monthly archives, so watch Chess.com rate limits and the 32-entry archive cache.
- [ ] **Rating chart overlay** — Plot both players' rating history for the selected mode on one chart. Requires fetching performance data for both players and adapting `RatingChart`.
