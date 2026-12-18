# Feature To-Do

## Overview (`/`)

## History (`/history`)

## Compare (`/compare`)

- [ ] **Copy link button** — Generalize `CopyProfileLinkButton` to accept a URL and reuse it here.
- [x] **Side-by-side stats table** — Ratings in all three modes, lifetime W/L/D, and win rate for both players, using data `useCompareProfile` already fetches.
- [ ] **Longer head-to-head window** — Add 6-month and 1-year periods. `useCompareArchive` would need more monthly archives, so watch Chess.com rate limits and the 32-entry archive cache.
- [ ] **Rating chart overlay** — Plot both players' rating history for the selected mode on one chart. Requires fetching performance data for both players and adapting `RatingChart`.
