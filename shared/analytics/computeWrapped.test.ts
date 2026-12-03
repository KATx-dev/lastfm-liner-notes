import { describe, expect, it } from 'vitest';
import { computeWrappedAnalytics } from './computeWrapped.ts';
import { sanitizeImageUrl } from './normalize.ts';
import { computeLongestStreak, getCalendarYearUtcBounds } from './timezone.ts';
import type { FetchCoverage, Scrobble, UserProfile } from '../types/domain.ts';

const baseProfile: UserProfile = {
  username: 'alice',
  displayName: 'Alice',
};

const makeCoverage = (status: FetchCoverage['status'] = 'complete'): FetchCoverage => ({
  requestedRange: { from: '2024-01-01T00:00:00.000Z', to: '2025-01-01T00:00:00.000Z', timezone: 'UTC' },
  pagesFetched: 1,
  totalPagesReported: 1,
  recordsFetched: 0,
  eligibleScrobbles: 0,
  status,
  cappedByPageLimit: status === 'partial',
  pageLimit: 50,
});

describe('computeWrappedAnalytics', () => {
  it('excludes nowPlaying, deduplicates identical timestamps, and preserves legitimate repeats', () => {
    const scrobbles: Scrobble[] = [
      { artist: 'Broadcast', track: 'Pendulum', nowPlaying: true },
      { artist: 'Broadcast', track: 'Pendulum', timestamp: 1704067200, nowPlaying: false },
      // Exact pagination overlap duplicate
      { artist: 'Broadcast', track: 'Pendulum', timestamp: 1704067200, nowPlaying: false },
      // Legitimate repeat 4 minutes later
      { artist: 'Broadcast', track: 'Pendulum', timestamp: 1704067440, nowPlaying: false },
    ];

    const res = computeWrappedAnalytics({
      profile: baseProfile,
      rawScrobbles: scrobbles,
      year: 2024,
      timezone: 'UTC',
      coverage: makeCoverage('complete'),
      freshness: { fetchedAt: '2024-12-31T00:00:00.000Z', cacheHit: false, staleAfter: '2024-12-31T00:10:00.000Z' },
    });

    expect(res.metrics.scrobbleCount.value).toBe(2);
    expect(res.metrics.uniqueTracks.value).toBe(1);
    expect(res.metrics.topTracks.value[0].playcount).toBe(2);
  });

  it('handles timezone midnight shifts and leap-day streaks accurately', () => {
    // 2025-12-31T20:00:00Z is 2026-01-01T01:30:00+05:30 in Asia/Kolkata
    const dec31Utc = Math.floor(Date.UTC(2025, 11, 31, 20, 0, 0) / 1000);
    const boundsKolkata = getCalendarYearUtcBounds(2026, 'Asia/Kolkata');
    expect(dec31Utc).toBeGreaterThanOrEqual(boundsKolkata.fromUnix);
    expect(dec31Utc).toBeLessThan(boundsKolkata.toUnix);

    const streak = computeLongestStreak(['2024-02-28', '2024-02-29', '2024-03-01', '2024-03-03']);
    expect(streak).toEqual({ days: 3, startDate: '2024-02-28', endDate: '2024-03-01' });
  });

  it('breaks ties deterministically by count DESC then normalizedName ASC and handles missing albums', () => {
    const scrobbles: Scrobble[] = [
      { artist: 'Zebra', track: 'One', timestamp: 1704153600, nowPlaying: false },
      { artist: 'Alpha', track: 'Two', timestamp: 1704240000, nowPlaying: false },
    ];

    const res = computeWrappedAnalytics({
      profile: baseProfile,
      rawScrobbles: scrobbles,
      year: 2024,
      timezone: 'UTC',
      coverage: makeCoverage('complete'),
      freshness: { fetchedAt: '2024-12-31T00:00:00.000Z', cacheHit: false, staleAfter: '2024-12-31T00:10:00.000Z' },
    });

    expect(res.metrics.topArtists.value.map((a) => a.name)).toEqual(['Alpha', 'Zebra']);
    expect(res.metrics.uniqueAlbums.value).toBe(0);
    expect(res.metrics.firstObservedArtist.value?.name).toBe('Zebra');
  });

  it('rejects Last.fm white-star placeholder image hashes', () => {
    expect(
      sanitizeImageUrl('https://lastfm.freetls.fastly.net/i/u/300x300/2a96cbd8b46e442fc41c2b86b821562f.png'),
    ).toBeUndefined();
    expect(
      sanitizeImageUrl('https://lastfm.freetls.fastly.net/i/u/300x300/abcdef1234567890.jpg'),
    ).toBe('https://lastfm.freetls.fastly.net/i/u/300x300/abcdef1234567890.jpg');
  });
});
