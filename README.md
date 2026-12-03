# Last.fm Liner Notes (Wrapped)

An animated, mobile-first Last.fm Wrapped story with deterministic TypeScript analytics, an explainable SQLite-backed Listening Twin matcher, and grounded Gemini AI narration with deterministic fallback.

## Setup

1. Copy `.env.example` to `.env` and fill in your server-side keys:
   - `LASTFM_API_KEY` (required for live Last.fm profile lookups)
   - `GEMINI_API_KEY` (optional; falls back cleanly to deterministic templates when omitted)
2. Install and run in development:
   ```bash
   npm install
   npm run dev
   ```
   - Web client: `http://localhost:5173`
   - API server: `http://localhost:8787`

## Default Pagination Explained

Last.fm's `user.getRecentTracks` returns at most **200 scrobbles per page**. Because every Wrapped slide requires a user's full timestamped scrobble list and Last.fm enforces a ~5 req/s rate limit, the app defaults to **250 pages (up to 50,000 scrobbles)** per recap (with an optional 500-page / 100,000-scrobble ultra-archive scan), and asks listeners at the start to wait about **60 seconds**:
- Users with $\le 50{,}000$ scrobbles in the selected year get **complete** coverage automatically.
- Users exceeding the active page ceiling get an explicit **partial** coverage badge with the exact page/date range reached, plus an option to load deeper history (up to 500 pages / 100,000 scrobbles).

## Database-Backed Listening Twin (`twin-v1.0`)

Because `tasteometer.compare` is deprecated by Last.fm, this app persists normalized aggregate taste vectors (never raw scrobble logs or passwords) into a local SQLite database (`WRAPPED_DB_PATH`):
- Every Wrapped lookup assigns or updates a sequential listener number (`#1`, `#2`, ...) and a personal check-back link (`/?twin=<token>`).
- When no qualified Twin match is found yet:
  - **Listeners #1–#30** see an early-tester notice (*"still counting Wrappeds"*) with their personal check-back link.
  - **Listeners > #30** see a *"unique so far"* notice while we keep searching, also with their personal check-back link.
- Revisiting the personal link re-queries the latest database pool automatically.

## Verification

```bash
npm run typecheck
npm test
npm run lint
npm run build
```
