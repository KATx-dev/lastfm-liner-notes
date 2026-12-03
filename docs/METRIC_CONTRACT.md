# Metric contract

Every metric exposed to UI or AI narration must carry provenance.

## Common envelope
```ts
type Metric<T> = {
  id: string;
  value: T;
  label: string;
  period: { from: string; to: string; timezone: string };
  method: string;
  coverage: "complete" | "partial" | "unknown";
  sourceRecordCount: number;
  caveat?: string;
};
```

## Required conventions
- `scrobbleCount`: count of eligible timestamped scrobbles in the reporting window.
- `uniqueArtists`, `uniqueAlbums`, `uniqueTracks`: unique normalized entities observed in the fetched window.
- `topArtists`, `topAlbums`, `topTracks`: descending counts with documented tie-breaking.
- `monthlyScrobbles`: grouped by selected timezone.
- `activeDays`: number of calendar dates containing at least one eligible scrobble.
- `longestStreak`: maximum consecutive local calendar dates with at least one eligible scrobble.
- `firstObservedArtist`: first appearance in the fetched dataset, not necessarily first-ever listening.
- `estimatedListeningMinutes`: optional estimate only; requires reliable durations and an explicit estimation model. Never call it exact listening time.

## Coverage states
- `complete`: all pages for the requested time window were fetched and validated.
- `partial`: known truncation, page cap, API error, or incomplete range.
- `unknown`: the system cannot prove completeness.

## AI narration contract
AI receives metric IDs, values, labels, periods, coverage, and caveats. Each factual generated statement must cite supporting metric IDs internally. Reject unsupported statements. The AI must not modify metric values.
