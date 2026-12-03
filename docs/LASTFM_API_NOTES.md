# Last.fm API implementation notes

These are engineering guardrails, not a substitute for the current official API reference. Verify method availability, parameters, authentication requirements, response fields, pagination behavior, and terms before implementation.

Official reference: https://www.last.fm/api

## Candidate methods
- `user.getInfo`: public profile metadata and account-level information.
- `user.getTopArtists`: top artists for a supported period.
- `user.getTopAlbums`: top albums for a supported period.
- `user.getTopTracks`: top tracks for a supported period.
- `user.getRecentTracks`: timestamped recent scrobbles; supports pagination and date filters according to the API method documentation.
- `user.getTopTags`: top tags associated with a user.
- `tasteometer.compare`: optional taste comparison signal; verify current method status, parameters, limits, and output before relying on it.

## Critical distinction: top lists vs scrobble history
A top-list endpoint is a pre-aggregated ranking for one of its supported periods. It is not a complete arbitrary date-range export. For a calendar-year Wrapped, use timestamped scrobbles and compute rankings locally when feasible. If complete history cannot be retrieved, label the result partial and explain the limitation.

## Pagination
- Read the response's pagination metadata.
- Use bounded page sizes and bounded concurrency.
- Continue until the requested date boundary is covered or the API reports no further pages.
- Record pages fetched, record count, requested window, oldest/newest timestamp, and any cap.
- Do not claim completeness if ingestion stopped due to a page cap, timeout, or API error.

## Timestamp and timezone
- Treat API timestamps as Unix timestamps where documented.
- Store canonical timestamps in UTC.
- Convert to the selected display timezone only for grouping by local day/month/hour.
- Include the timezone in the recap settings or methodology.
- Test year boundaries and daylight-saving transitions for supported timezones.

## Scrobble semantics
A scrobble is a Last.fm-recorded listening event under Last.fm's scrobbling rules. It is not guaranteed to mean the entire track was heard. Do not infer exact listening duration from scrobble count.

## API credentials
- An API key is generally required for API access; verify current registration and use requirements.
- Keep any shared secret, session key, and authenticated credentials server-side.
- Never request a user's Last.fm password.
- Review Last.fm API terms and attribution requirements before release.

## References to verify during implementation
- https://www.last.fm/api/show/user.getInfo
- https://www.last.fm/api/show/user.getTopArtists
- https://www.last.fm/api/show/user.getTopAlbums
- https://www.last.fm/api/show/user.getTopTracks
- https://www.last.fm/api/show/user.getRecentTracks
- https://www.last.fm/api/show/user.getTopTags
- https://www.last.fm/api/show/tasteometer.compare
