import { computeWrappedAnalytics, type ArtistTagInput } from '../../shared/analytics/computeWrapped.ts';
import { normalizeName } from '../../shared/analytics/normalize.ts';
import { getCalendarYearUtcBounds } from '../../shared/analytics/timezone.ts';
import { buildDeterministicNarration } from '../../shared/storytelling/fallbackNarrator.ts';
import { compareListeningTwins, type TwinInputUser } from '../../shared/twin/compareTwin.ts';
import type { StoryNarration } from '../../shared/types/story.ts';
import type { TwinComparison, TwinSearchResult } from '../../shared/types/twin.ts';
import type { WrappedAnalytics } from '../../shared/types/metrics.ts';
import type { WrappedTwinStore, PersistedWrappedProfile } from '../db/wrappedStore.ts';
import { LastfmProviderError, type LastfmProvider } from '../providers/lastfm/types.ts';
import type { GeminiStoryNarrator } from './geminiNarrator.ts';

export interface WrappedBundleResponse {
  analytics: WrappedAnalytics;
  narration: StoryNarration;
  twin: TwinSearchResult;
}

export interface TwinCheckResponse {
  profile: {
    username: string;
    displayName?: string;
    avatarUrl?: string;
    year: number;
    timezone: string;
    scrobbleCount: number;
    archetype: string;
    topArtists: Array<{ name: string; playcount: number }>;
  };
  twin: TwinSearchResult;
}

async function mapWithBoundedConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx]);
    }
  });

  await Promise.all(runners);
  return results;
}

export type DataSource = 'listenbrainz' | 'lastfm';

export interface WrappedServiceProviders {
  listenbrainz: LastfmProvider;
  lastfm?: LastfmProvider;
}

export class WrappedService {
  private readonly providers: WrappedServiceProviders;
  private readonly store: WrappedTwinStore;
  private readonly narrator: GeminiStoryNarrator;
  private readonly defaultMaxPages: number;

  constructor(params: {
    providers: WrappedServiceProviders;
    store: WrappedTwinStore;
    narrator: GeminiStoryNarrator;
    defaultMaxPages: number;
  }) {
    this.providers = params.providers;
    this.store = params.store;
    this.narrator = params.narrator;
    this.defaultMaxPages = params.defaultMaxPages;
  }

  private resolveProvider(source: DataSource): LastfmProvider {
    if (source === 'lastfm') {
      if (!this.providers.lastfm) {
        throw new LastfmProviderError(
          'INVALID_API_KEY',
          'Direct Last.fm lookup requires a server LASTFM_API_KEY (Last.fm Pro). Use ListenBrainz mode instead.',
          false,
          400,
        );
      }
      return this.providers.lastfm;
    }
    return this.providers.listenbrainz;
  }

  async generateWrapped(params: {
    username: string;
    year: number;
    timezone: string;
    source?: DataSource;
    maxPages?: number;
    refresh?: boolean;
    useAi?: boolean;
  }): Promise<WrappedBundleResponse> {
    const cleanUser = params.username.trim();
    const provider = this.resolveProvider(params.source ?? 'listenbrainz');
    const effectiveMaxPages = Math.max(1, Math.min(500, params.maxPages ?? this.defaultMaxPages));
    const bounds = getCalendarYearUtcBounds(params.year, params.timezone);

    const [{ profile, cacheHit: infoCache }, { result: ingestion, cacheHit: tracksCache }] =
      await Promise.all([
        provider.getUserInfo(cleanUser),
        provider.getRecentTracksWindow({
          username: cleanUser,
          fromUnix: bounds.fromUnix,
          toUnix: bounds.toUnix,
          timezone: bounds.timezone,
          maxPages: effectiveMaxPages,
          bypassCache: params.refresh,
        }),
      ]);

    const albumImages = await provider
      .getUserTopAlbumsImages(profile.username, '12month', 60)
      .catch(() => ({}));

    // Pre-pass counts to identify top 12 artists for community tag enrichment
    const prelimCounts = new Map<string, { name: string; mbid?: string; count: number }>();
    for (const s of ingestion.scrobbles) {
      if (s.nowPlaying || typeof s.timestamp !== 'number') continue;
      if (s.timestamp < bounds.fromUnix || s.timestamp >= bounds.toUnix) continue;
      const key = normalizeName(s.artist);
      if (!key) continue;
      const prev = prelimCounts.get(key);
      if (prev) prev.count += 1;
      else prelimCounts.set(key, { name: s.artist, mbid: s.artistMbid, count: 1 });
    }

    const topArtistCandidates = Array.from(prelimCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);

    const artistTags: ArtistTagInput[] = await mapWithBoundedConcurrency(
      topArtistCandidates,
      2,
      (artist) => provider.getArtistTopTags(artist.name, artist.mbid),
    );

    const nowMs = Date.now();
    const analytics = computeWrappedAnalytics({
      profile,
      rawScrobbles: ingestion.scrobbles,
      year: params.year,
      timezone: bounds.timezone,
      coverage: ingestion.coverage,
      freshness: {
        fetchedAt: new Date(nowMs).toISOString(),
        cacheHit: infoCache && tracksCache && !params.refresh,
        staleAfter: new Date(nowMs + 10 * 60 * 1000).toISOString(),
      },
      artistTags,
      artistImageOverrides: albumImages,
    });

    const persisted = await this.store.upsertProfile({
      username: profile.username,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      year: params.year,
      timezone: bounds.timezone,
      scrobbleCount: analytics.metrics.scrobbleCount.value,
      coverageStatus: analytics.coverage.status,
      archetype: analytics.metrics.listeningPersonality.value.archetype,
      topArtists: analytics.metrics.topArtists.value,
      topTracks: analytics.metrics.topTracks.value,
    });

    const twin = await this.store.findTwinForProfile(persisted);

    const narration =
      params.useAi === false
        ? buildDeterministicNarration(analytics, twin)
        : await this.narrator.narrate(analytics, twin);

    return { analytics, narration, twin };
  }

  async checkTwinByToken(token: string): Promise<TwinCheckResponse | null> {
    const profile: PersistedWrappedProfile | null = await this.store.getByToken(token);
    if (!profile) return null;

    const twin = await this.store.findTwinForProfile(profile);
    return {
      profile: {
        username: profile.username,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
        year: profile.year,
        timezone: profile.timezone,
        scrobbleCount: profile.scrobbleCount,
        archetype: profile.archetype,
        topArtists: profile.topArtists.slice(0, 5).map((a) => ({
          name: a.name,
          playcount: a.playcount,
        })),
      },
      twin,
    };
  }

  async compareExplicitUsers(params: {
    userA: string;
    userB: string;
    year: number;
    source?: DataSource;
  }): Promise<TwinComparison> {
    const cleanA = params.userA.trim();
    const cleanB = params.userB.trim();
    const source = params.source ?? 'listenbrainz';
    const provider = this.resolveProvider(source);
    if (cleanA.toLowerCase() === cleanB.toLowerCase()) {
      throw new LastfmProviderError('INVALID_USERNAME', 'Enter two different usernames to compare.', false, 400);
    }

    const [savedA, savedB] = await Promise.all([
      this.store.getByUsernameAndYear(cleanA, params.year),
      this.store.getByUsernameAndYear(cleanB, params.year),
    ]);

    const loadSide = async (
      username: string,
      saved: PersistedWrappedProfile | null,
    ): Promise<{ side: TwinInputUser; sourceLabel: string }> => {
      if (saved && saved.topArtists.length > 0) {
        return {
          side: {
            username: saved.username,
            displayName: saved.displayName,
            avatarUrl: saved.avatarUrl,
            scrobbleCount: saved.scrobbleCount,
            topArtists: saved.topArtists,
            topTracks: saved.topTracks,
          },
          sourceLabel: `${saved.year} Wrapped`,
        };
      }

      const [{ profile }, topArtists, topTracks] = await Promise.all([
        provider.getUserInfo(username),
        provider.getUserTopArtists(username, '12month', 100),
        provider.getUserTopTracks(username, '12month', 100),
      ]);

      const sampleScrobbles = topArtists.reduce((sum, a) => sum + a.playcount, 0);
      return {
        side: {
          username: profile.username,
          displayName: profile.displayName,
          avatarUrl: profile.avatarUrl,
          scrobbleCount: sampleScrobbles,
          topArtists,
          topTracks,
        },
        sourceLabel: source === 'listenbrainz' ? 'ListenBrainz yearly stats' : 'Last.fm 12-month top lists',
      };
    };

    const [sideA, sideB] = await Promise.all([loadSide(cleanA, savedA), loadSide(cleanB, savedB)]);
    const periodLabel =
      sideA.sourceLabel === sideB.sourceLabel
        ? sideA.sourceLabel
        : `${sideA.sourceLabel} vs ${sideB.sourceLabel}`;

    return compareListeningTwins(sideA.side, sideB.side, periodLabel);
  }
}
