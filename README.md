# Last.fm Liner Notes (Wrapped)

An animated, mobile-first Last.fm Wrapped story with deterministic TypeScript analytics, an explainable SQLite-backed Listening Twin matcher, and grounded Gemini AI narration with deterministic fallback.

## Setup

ListenBrainz keyless public lookups work **out of the box with no Last.fm API key required**:
1. Copy `.env.example` to `.env` (optionally add `GEMINI_API_KEY` for AI liner notes; deterministic templates run automatically if omitted, and `LASTFM_API_KEY` is optional if you have Last.fm Pro).
2. Install and run in development:
   ```bash
   npm install
   npm run dev
   ```
   - Web client: `http://localhost:5173`
   - API server: `http://localhost:8787`

## How Listeners Import Their Last.fm History (Free)

Because Last.fm now requires Last.fm Pro to create new developer API keys, users can import their Last.fm listening history into **ListenBrainz** for free and run their Wrapped using their ListenBrainz username:
1. Create a free ListenBrainz account at `https://listenbrainz.org/login/`.
2. In Last.fm **Settings → Privacy**, uncheck *"Hide recent listening information"*.
3. Open `https://listenbrainz.org/settings/import/` to import your Last.fm scrobbles, then enter your **ListenBrainz username** in the app.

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

## Deploy to Vercel

This repo includes [vercel.json](vercel.json) and [api/index.ts](api/index.ts) for Vercel deployment:
1. Push your branch to GitHub (`git push -u origin main`).
2. Import `KATx-dev/lastfm-liner-notes` in Vercel (`vercel.com/new`) or run `npx vercel --prod`.
3. Add optional Environment Variables in Vercel Project Settings:
   - `GEMINI_API_KEY` (for Gemini AI narration; falls back to deterministic templates if omitted)
   - `LASTFM_API_KEY` (only if you have Last.fm Pro; ListenBrainz keyless mode works without it)
4. **Database note on Vercel:** Serverless `/tmp/wrapped.sqlite` is ephemeral across cold starts. For permanent multi-user Listening Twin persistence in production on Vercel, connect a hosted Postgres database (such as Supabase).

## Verification

```bash
npm run typecheck
npm test
npm run lint
npm run build
```
