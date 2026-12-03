import { describe, expect, it } from 'vitest';
import { computeWrappedAnalytics } from '../analytics/computeWrapped.ts';
import { buildDeterministicNarration } from './fallbackNarrator.ts';
import { validateAndMergeNarration } from './claimValidator.ts';

describe('claimValidator', () => {
  const analytics = computeWrappedAnalytics({
    profile: { username: 'alice', displayName: 'Alice' },
    rawScrobbles: [
      { artist: 'Broadcast', track: 'Pendulum', timestamp: 1704067200, nowPlaying: false },
    ],
    year: 2024,
    timezone: 'UTC',
    coverage: {
      requestedRange: { from: '2024-01-01T00:00:00.000Z', to: '2025-01-01T00:00:00.000Z', timezone: 'UTC' },
      pagesFetched: 1,
      totalPagesReported: 1,
      recordsFetched: 1,
      eligibleScrobbles: 1,
      status: 'complete',
      cappedByPageLimit: false,
      pageLimit: 50,
    },
    freshness: {
      fetchedAt: '2024-12-31T00:00:00.000Z',
      cacheHit: false,
      staleAfter: '2024-12-31T00:10:00.000Z',
    },
  });

  it('rejects unsupported superlatives and falls back per slide safely', () => {
    const fallback = buildDeterministicNarration(analytics);
    const merged = validateAndMergeNarration(
      {
        topArtist: {
          headline: "You're Broadcast's biggest fan!",
          body: 'Nobody loves them more.',
          supportingMetricIds: ['topArtists'],
          tone: 'playful',
        },
        scale: {
          headline: '1 scrobble logged',
          body: 'One track across one active day.',
          supportingMetricIds: ['scrobbleCount', 'activeDays'],
          tone: 'editorial',
        },
      },
      analytics,
      fallback,
    );

    expect(merged.valid).toBe(false);
    expect(merged.sanitizedSlides.topArtist.headline).toBe(fallback.slides.topArtist.headline);
    expect(merged.sanitizedSlides.scale.headline).toBe('1 scrobble logged');
  });
});
