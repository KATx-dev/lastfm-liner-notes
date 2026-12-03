---
name: music-analytics
description: >-
  Computes defensible music statistics, yearly rankings, listening timelines, streaks, and discovery metrics from Last.fm scrobbles. Use when designing or validating Wrapped analytics.
---

# Music Analytics Specialist

## Mission
Turn timestamped scrobbles into reproducible, explainable Wrapped statistics. Calculations—not generative AI—are the source of truth.

## Core rules
- Define the reporting window explicitly: calendar year in a selected timezone, represented internally as UTC boundaries.
- Make the timezone choice visible. If the product defaults to the user's local timezone, explain that timestamps near midnight may move between dates.
- Deduplicate only when there is evidence of duplicate ingestion. Do not merge legitimate repeated plays.
- Exclude `nowPlaying` records from completed-play metrics.
- A scrobble is not proof that a full track was played. Never equate scrobble count with exact listening time.
- Keep raw source records or reproducible aggregates sufficient to audit every result.
- Label incomplete coverage and never present partial history as a complete year.

## Required metrics
Implement deterministic functions for:
1. Total scrobbles in range.
2. Unique tracks, albums, and artists (using stable IDs when available, otherwise carefully normalized names).
3. Top artists, tracks, and albums by scrobble count.
4. Monthly scrobble totals.
5. Daily and weekday activity.
6. Hour-of-day distribution.
7. Active days and longest consecutive active-day streak.
8. First-seen artists/tracks within the fetched dataset (label as first observed, not necessarily first-ever).
9. Repeat intensity: plays per unique track/artist.
10. Listening diversity, with a documented formula (e.g. normalized entropy); do not label a custom score as an industry-standard measure.

## Ranking rules
- Define tie-breaking consistently (count descending, then normalized name ascending).
- Keep the reporting window attached to every ranking.
- Do not mix all-time Last.fm top lists with calendar-year scrobbles.
- Use full timestamped scrobbles for custom periods when feasible; top-list endpoints are not a substitute for complete period data.
- When pagination is truncated, mark rankings as partial and avoid claiming definitive rank positions beyond observed records.

## Listening-time estimates
If showing estimated minutes:
- Prefer known track durations only when reliably matched.
- State assumptions about repeated plays and incomplete scrobbles.
- If duration is unavailable, do not invent it.
- Prefer presenting scrobbles and active listening days instead of false precision.

## Validation
Create fixture-driven tests for:
- year boundary and leap day
- timezone conversion around midnight
- duplicate ingestion
- now-playing exclusion
- tied rankings
- empty month
- incomplete pagination
- users with fewer records than the page size
- repeated track plays
- missing artist/album metadata

## Output contract
Each analytics result should include:
- `value`
- `label`
- `period`
- `method` or formula identifier
- `coverage` (complete/partial/unknown)
- `sourceRecordCount`
- `caveat` when needed

## Definition of done
A second engineer can recompute every metric from the same input and obtain the same result. All claims are supported by deterministic code and tests.
