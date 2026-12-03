import {
  cleanDisplayName,
  normalizeName,
  sanitizeImageUrl,
} from '../../../shared/analytics/normalize.ts';
import type { ArtistTagInput } from '../../../shared/analytics/computeWrapped.ts';
import type {
  ArtistStat,
  FetchCoverage,
  Scrobble,
  TrackStat,
  UserProfile,
} from '../../../shared/types/domain.ts';
import {
  LastfmProviderError,
  type LastfmProvider,
  type RecentTracksIngestionResult,
} from '../lastfm/types.ts';

const LISTENBRAINZ_API = 'https://api.listenbrainz.org/1';
const MUSICBRAINZ_API = 'https://musicbrainz.org/ws/2';
const COVER_ART_ARCHIVE = 'https://coverartarchive.org';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface ListenBrainzClientOptions {
  userAgent: string;
  fetchImpl?: typeof fetch;
  minIntervalMs?: number;
  requestTimeoutMs?: number;
  maxRetries?: number;
}

interface ListenBrainzListenNode {
  listened_at?: number;
  track_metadata?: {
    artist_name?: string;
    track_name?: string;
    release_name?: string;
    mbid_mapping?: {
      artist_mbids?: string[];
      recording_mbid?: string;
      release_mbid?: string;
      caa_id?: number;
      caa_release_mbid?: string;
    };
  };
}

function buildCoverArtUrl(mapping?: NonNullable<ListenBrainzListenNode['track_metadata']>['mbid_mapping']): string | undefined {
  if (!mapping?.caa_release_mbid || !mapping?.caa_id) return undefined;
  return sanitizeImageUrl(`${COVER_ART_ARCHIVE}/release/${mapping.caa_release_mbid}/${mapping.caa_id}-250.jpg`);
}

export class ListenBrainzClient implements LastfmProvider {
  private readonly userAgent: string;
  private readonly fetchImpl: typeof fetch;
  private readonly minIntervalMs: number;
  private readonly requestTimeoutMs: number;
  private readonly maxRetries: number;

  private readonly cache = new Map<string, CacheEntry<unknown>>();
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private lastLbRequestAt = 0;
  private lbGate: Promise<void> = Promise.resolve();
  private lastMbRequestAt = 0;
  private mbGate: Promise<void> = Promise.resolve();

  constructor(options: ListenBrainzClientOptions) {
    this.userAgent = options.userAgent;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.minIntervalMs = options.minIntervalMs ?? 1050; // Stay safely under ListenBrainz 1 req/sec rule
    this.requestTimeoutMs = options.requestTimeoutMs ?? 15_000;
    this.maxRetries = options.maxRetries ?? 3;
  }

  private async gateRequest(kind: 'lb' | 'mb'): Promise<void> {
    if (kind === 'lb') {
      const prev = this.lbGate;
      let release!: () => void;
      this.lbGate = new Promise<void>((r) => {
        release = r;
      });
      await prev;
      const elapsed = Date.now() - this.lastLbRequestAt;
      if (elapsed < this.minIntervalMs) {
        await new Promise((r) => setTimeout(r, this.minIntervalMs - elapsed));
      }
      this.lastLbRequestAt = Date.now();
      release();
      return;
    }

    const prev = this.mbGate;
    let release!: () => void;
    this.mbGate = new Promise<void>((r) => {
      release = r;
    });
    await prev;
    const elapsed = Date.now() - this.lastMbRequestAt;
    if (elapsed < Math.max(1100, this.minIntervalMs)) {
      await new Promise((r) => setTimeout(r, Math.max(1100, this.minIntervalMs) - elapsed));
    }
    this.lastMbRequestAt = Date.now();
    release();
  }

  private async fetchJson<T>(url: string, kind: 'lb' | 'mb'): Promise<{ status: number; data: T | null }> {
    let attempt = 0;
    while (true) {
      attempt += 1;
      await this.gateRequest(kind);

      try {
        const res = await this.fetchImpl(url, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'User-Agent': this.userAgent,
          },
          signal: AbortSignal.timeout(this.requestTimeoutMs),
        });

        const remainingHeader = res.headers.get('X-RateLimit-Remaining');
        const resetInHeader = res.headers.get('X-RateLimit-Reset-In');
        const remaining = remainingHeader !== null ? Number(remainingHeader) : null;
        const resetIn = resetInHeader !== null ? Number(resetInHeader) : null;

        if (res.status === 404) {
          throw new LastfmProviderError(
            'USER_NOT_FOUND',
            'ListenBrainz user was not found. Double-check your username.',
            false,
            404,
          );
        }

        if (res.status === 429) {
          const waitSec = resetIn && Number.isFinite(resetIn) && resetIn > 0 ? resetIn : 2 * attempt;
          if (attempt >= this.maxRetries) {
            throw new LastfmProviderError(
              'RATE_LIMITED',
              'ListenBrainz rate limit reached. Please wait a moment and try again.',
              true,
              429,
            );
          }
          await new Promise((r) => setTimeout(r, waitSec * 1000 + 150));
          continue;
        }

        if (res.status === 204) {
          return { status: 204, data: null };
        }

        if (!res.ok) {
          const retryable = res.status >= 500;
          throw new LastfmProviderError(
            'SERVICE_OFFLINE',
            `ListenBrainz HTTP ${res.status}`,
            retryable,
            res.status,
          );
        }

        let parsed: T;
        try {
          parsed = (await res.json()) as T;
        } catch {
          throw new LastfmProviderError('MALFORMED_RESPONSE', 'ListenBrainz returned invalid JSON.', true, 502);
        }

        if (remaining !== null && remaining <= 0 && resetIn && resetIn > 0 && this.minIntervalMs > 0) {
          await new Promise((r) => setTimeout(r, resetIn * 1000 + 100));
        }

        return { status: res.status, data: parsed };
      } catch (err) {
        const mapped =
          err instanceof LastfmProviderError
            ? err
            : err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')
              ? new LastfmProviderError('NETWORK_TIMEOUT', 'ListenBrainz request timed out.', true, 504)
              : new LastfmProviderError(
                  'SERVICE_OFFLINE',
                  err instanceof Error ? err.message : 'Network error calling ListenBrainz.',
                  true,
                  502,
                );

        if (!mapped.retryable || attempt >= this.maxRetries) {
          throw mapped;
        }

        const backoff = 500 * 2 ** (attempt - 1) + Math.floor(Math.random() * 200);
        await new Promise((r) => setTimeout(r, backoff));
      }
    }
  }

  private async cachedDeduplicated<T>(
    cacheKey: string,
    ttlMs: number,
    bypassCache: boolean,
    loader: () => Promise<T>,
  ): Promise<{ data: T; cacheHit: boolean }> {
    const now = Date.now();
    if (!bypassCache) {
      const cached = this.cache.get(cacheKey);
      if (cached && cached.expiresAt > now) {
        return { data: cached.value as T, cacheHit: true };
      }
    }

    const existing = this.inFlight.get(cacheKey);
    if (existing) {
      return { data: (await existing) as T, cacheHit: false };
    }

    const promise = loader()
      .then((res) => {
        this.cache.set(cacheKey, { value: res, expiresAt: Date.now() + ttlMs });
        return res;
      })
      .finally(() => {
        this.inFlight.delete(cacheKey);
      });

    this.inFlight.set(cacheKey, promise);
    return { data: await promise, cacheHit: false };
  }

  async getUserInfo(username: string): Promise<{ profile: UserProfile; cacheHit: boolean }> {
    const clean = username.trim();
    const { data, cacheHit } = await this.cachedDeduplicated(
      `lb:user:${clean.toLowerCase()}`,
      15 * 60 * 1000,
      false,
      async () => {
        const url = `${LISTENBRAINZ_API}/user/${encodeURIComponent(clean)}/listen-count`;
        const { data: res } = await this.fetchJson<{ payload?: { count?: number } }>(url, 'lb');
        const count = res?.payload?.count;

        return {
          username: clean,
          displayName: clean,
          profileUrl: `https://listenbrainz.org/user/${encodeURIComponent(clean)}/`,
          playcount: typeof count === 'number' && Number.isFinite(count) ? count : undefined,
        } satisfies UserProfile;
      },
    );
    return { profile: data, cacheHit };
  }

  async getRecentTracksWindow(params: {
    username: string;
    fromUnix: number;
    toUnix: number;
    timezone: string;
    maxPages: number;
    bypassCache?: boolean;
  }): Promise<{ result: RecentTracksIngestionResult; cacheHit: boolean }> {
    const clean = params.username.trim();
    const cacheKey = `lb:listens:${clean.toLowerCase()}:${params.fromUnix}:${params.toUnix}:${params.maxPages}`;

    const { data, cacheHit } = await this.cachedDeduplicated(
      cacheKey,
      10 * 60 * 1000,
      Boolean(params.bypassCache),
      async () => {
        const pageSize = 1000; // ListenBrainz MAX_ITEMS_PER_GET = 1000
        const minTsExclusive = params.fromUnix - 1;
        let cursorMaxTs = params.toUnix;
        const scrobbles: Scrobble[] = [];
        let pagesFetched = 0;
        let cappedByPageLimit = false;
        let partialReason: string | undefined;
        let reachedEnd = false;

        while (pagesFetched < params.maxPages) {
          const url = `${LISTENBRAINZ_API}/user/${encodeURIComponent(clean)}/listens?count=${pageSize}&min_ts=${minTsExclusive}&max_ts=${cursorMaxTs}`;

          let payload: { listens?: ListenBrainzListenNode[] } | undefined;
          try {
            const res = await this.fetchJson<{ payload?: { listens?: ListenBrainzListenNode[] } }>(url, 'lb');
            payload = res.data?.payload;
          } catch (err) {
            if (pagesFetched > 0 && err instanceof LastfmProviderError && err.code !== 'USER_NOT_FOUND') {
              partialReason = `ListenBrainz pagination stopped after page ${pagesFetched} (${err.message}).`;
              cappedByPageLimit = true;
              break;
            }
            throw err;
          }

          pagesFetched += 1;
          const listens = Array.isArray(payload?.listens) ? payload!.listens! : [];
          if (listens.length === 0) {
            reachedEnd = true;
            break;
          }

          let oldestInBatch = cursorMaxTs;
          for (const item of listens) {
            const ts = item.listened_at;
            const meta = item.track_metadata;
            if (typeof ts !== 'number' || !Number.isFinite(ts) || !meta?.artist_name || !meta?.track_name) {
              continue;
            }
            if (ts < oldestInBatch) oldestInBatch = ts;

            const mapping = meta.mbid_mapping;
            scrobbles.push({
              artist: meta.artist_name,
              artistMbid: mapping?.artist_mbids?.[0],
              track: meta.track_name,
              trackMbid: mapping?.recording_mbid,
              album: meta.release_name || undefined,
              albumMbid: mapping?.release_mbid,
              timestamp: ts,
              nowPlaying: false,
              imageUrl: buildCoverArtUrl(mapping),
            });
          }

          if (listens.length < pageSize || oldestInBatch <= params.fromUnix) {
            reachedEnd = true;
            break;
          }

          if (oldestInBatch >= cursorMaxTs) {
            // Defensive guard if a dense batch shares identical timestamps
            cursorMaxTs -= 1;
          } else {
            cursorMaxTs = oldestInBatch;
          }
        }

        if (!reachedEnd && !partialReason) {
          cappedByPageLimit = true;
          partialReason = `Reached the ${params.maxPages}-page fetch cap (${pagesFetched} pages; ${scrobbles.length.toLocaleString('en-US')} listens). Older listens in this year are excluded unless you load deeper history.`;
        }

        const timestamps = scrobbles
          .filter((s) => typeof s.timestamp === 'number')
          .map((s) => s.timestamp!);
        const oldestTs = timestamps.length > 0 ? Math.min(...timestamps) : undefined;
        const newestTs = timestamps.length > 0 ? Math.max(...timestamps) : undefined;

        const coverage: FetchCoverage = {
          requestedRange: {
            from: new Date(params.fromUnix * 1000).toISOString(),
            to: new Date(params.toUnix * 1000).toISOString(),
            timezone: params.timezone,
          },
          fetchedRange: {
            oldestTimestamp: oldestTs ? new Date(oldestTs * 1000).toISOString() : undefined,
            newestTimestamp: newestTs ? new Date(newestTs * 1000).toISOString() : undefined,
          },
          pagesFetched,
          totalPagesReported: reachedEnd ? pagesFetched : pagesFetched + 1,
          recordsFetched: scrobbles.length,
          eligibleScrobbles: scrobbles.length,
          status: reachedEnd && !partialReason ? 'complete' : 'partial',
          reason: partialReason,
          cappedByPageLimit,
          pageLimit: params.maxPages,
        };

        return { scrobbles, coverage };
      },
    );

    return { result: data, cacheHit };
  }

  async getUserTopArtists(username: string): Promise<ArtistStat[]> {
    const clean = username.trim();
    const url = `${LISTENBRAINZ_API}/stats/user/${encodeURIComponent(clean)}/artists?range=year&count=100`;
    try {
      const { status, data } = await this.fetchJson<{
        payload?: { artists?: Array<{ artist_name?: string; artist_mbids?: string[]; listen_count?: number }> };
      }>(url, 'lb');
      if (status !== 204 && data?.payload?.artists && data.payload.artists.length > 0) {
        const list = data.payload.artists.filter((a) => a.artist_name);
        const total = list.reduce((s, a) => s + (a.listen_count ?? 0), 0) || 1;
        return list.map((a, idx) => {
          const name = cleanDisplayName(a.artist_name);
          const count = a.listen_count ?? 0;
          const mbid = a.artist_mbids?.[0];
          return {
            key: mbid ? `mbid:${mbid.toLowerCase()}` : `name:${normalizeName(name)}`,
            mbid,
            name,
            playcount: count,
            rank: idx + 1,
            share: count / total,
            sourcePeriod: 'listenbrainz-year',
          };
        });
      }
    } catch {
      // Fall back to recent listens sample below
    }

    const now = Math.floor(Date.now() / 1000);
    const { result } = await this.getRecentTracksWindow({
      username: clean,
      fromUnix: now - 365 * 86_400,
      toUnix: now + 60,
      timezone: 'UTC',
      maxPages: 2,
    });
    const counts = new Map<string, { name: string; mbid?: string; count: number }>();
    for (const s of result.scrobbles) {
      const k = normalizeName(s.artist);
      const prev = counts.get(k);
      if (prev) prev.count += 1;
      else counts.set(k, { name: s.artist, mbid: s.artistMbid, count: 1 });
    }
    const sorted = Array.from(counts.values()).sort((a, b) => b.count - a.count).slice(0, 100);
    const total = sorted.reduce((s, a) => s + a.count, 0) || 1;
    return sorted.map((a, idx) => ({
      key: a.mbid ? `mbid:${a.mbid.toLowerCase()}` : `name:${normalizeName(a.name)}`,
      mbid: a.mbid,
      name: a.name,
      playcount: a.count,
      rank: idx + 1,
      share: a.count / total,
      sourcePeriod: 'listenbrainz-sample',
    }));
  }

  async getUserTopTracks(username: string): Promise<TrackStat[]> {
    const clean = username.trim();
    const url = `${LISTENBRAINZ_API}/stats/user/${encodeURIComponent(clean)}/recordings?range=year&count=100`;
    try {
      const { status, data } = await this.fetchJson<{
        payload?: {
          recordings?: Array<{
            track_name?: string;
            artist_name?: string;
            recording_mbid?: string;
            listen_count?: number;
          }>;
        };
      }>(url, 'lb');
      if (status !== 204 && data?.payload?.recordings && data.payload.recordings.length > 0) {
        const list = data.payload.recordings.filter((r) => r.track_name && r.artist_name);
        const total = list.reduce((s, r) => s + (r.listen_count ?? 0), 0) || 1;
        return list.map((r, idx) => {
          const name = cleanDisplayName(r.track_name);
          const artistName = cleanDisplayName(r.artist_name);
          const count = r.listen_count ?? 0;
          return {
            key: r.recording_mbid
              ? `mbid:${r.recording_mbid.toLowerCase()}`
              : `name:${normalizeName(artistName)}::${normalizeName(name)}`,
            mbid: r.recording_mbid,
            name,
            artistName,
            playcount: count,
            rank: idx + 1,
            share: count / total,
            sourcePeriod: 'listenbrainz-year',
          };
        });
      }
    } catch {
      // Fall back to recent listens sample below
    }

    const now = Math.floor(Date.now() / 1000);
    const { result } = await this.getRecentTracksWindow({
      username: clean,
      fromUnix: now - 365 * 86_400,
      toUnix: now + 60,
      timezone: 'UTC',
      maxPages: 2,
    });
    const counts = new Map<string, { name: string; artistName: string; mbid?: string; count: number }>();
    for (const s of result.scrobbles) {
      const k = `${normalizeName(s.artist)}::${normalizeName(s.track)}`;
      const prev = counts.get(k);
      if (prev) prev.count += 1;
      else counts.set(k, { name: s.track, artistName: s.artist, mbid: s.trackMbid, count: 1 });
    }
    const sorted = Array.from(counts.values()).sort((a, b) => b.count - a.count).slice(0, 100);
    const total = sorted.reduce((s, t) => s + t.count, 0) || 1;
    return sorted.map((t, idx) => ({
      key: t.mbid ? `mbid:${t.mbid.toLowerCase()}` : `name:${normalizeName(t.artistName)}::${normalizeName(t.name)}`,
      mbid: t.mbid,
      name: t.name,
      artistName: t.artistName,
      playcount: t.count,
      rank: idx + 1,
      share: t.count / total,
      sourcePeriod: 'listenbrainz-sample',
    }));
  }

  async getUserTopAlbumsImages(): Promise<Record<string, string | undefined>> {
    // Cover Art Archive release images are already extracted per listen via caa_release_mbid/caa_id
    return {};
  }

  async getArtistTopTags(artistName: string, mbid?: string): Promise<ArtistTagInput> {
    if (!mbid) {
      return { artistName, tags: [] };
    }

    const { data } = await this.cachedDeduplicated(
      `mb:artistTags:${mbid.toLowerCase()}`,
      24 * 60 * 60 * 1000,
      false,
      async () => {
        try {
          const url = `${MUSICBRAINZ_API}/artist/${encodeURIComponent(mbid)}?inc=genres&fmt=json`;
          const { data: res } = await this.fetchJson<{
            genres?: Array<{ name?: string; count?: number }>;
          }>(url, 'mb');
          const genres = Array.isArray(res?.genres) ? res!.genres! : [];
          const maxVotes = Math.max(1, ...genres.map((g) => g.count ?? 0));
          return {
            artistName,
            tags: genres
              .filter((g) => typeof g.name === 'string' && g.name.trim().length > 0)
              .map((g) => ({
                name: g.name!.trim(),
                count: Math.max(10, Math.round(((g.count ?? 1) / maxVotes) * 100)),
              })),
          };
        } catch {
          return { artistName, tags: [] };
        }
      },
    );

    return data;
  }
}
