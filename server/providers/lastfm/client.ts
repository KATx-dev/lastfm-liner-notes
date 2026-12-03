import {
  cleanDisplayName,
  normalizeName,
  sanitizeImageUrl,
} from '../../../shared/analytics/normalize.ts';
import type {
  ArtistStat,
  FetchCoverage,
  Scrobble,
  TrackStat,
  UserProfile,
} from '../../../shared/types/domain.ts';
import type { ArtistTagInput } from '../../../shared/analytics/computeWrapped.ts';
import {
  LastfmProviderError,
  type LastfmProvider,
  type RecentTracksIngestionResult,
  type RecentTracksPageResult,
} from './types.ts';

const LASTFM_ENDPOINT = 'https://ws.audioscrobbler.com/2.0/';

interface LastfmImageNode {
  '#text'?: string;
  size?: string;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface HttpLastfmClientOptions {
  apiKey: string;
  userAgent: string;
  fetchImpl?: typeof fetch;
  minIntervalMs?: number;
  requestTimeoutMs?: number;
  maxRetries?: number;
}

function pickBestImage(images?: LastfmImageNode[]): string | undefined {
  if (!Array.isArray(images)) return undefined;
  const preferredOrder = ['extralarge', 'large', 'mega', 'medium', 'small'];
  for (const size of preferredOrder) {
    const match = images.find((img) => img.size === size && img['#text']);
    const cleaned = sanitizeImageUrl(match?.['#text']);
    if (cleaned) return cleaned;
  }
  for (const img of images) {
    const cleaned = sanitizeImageUrl(img['#text']);
    if (cleaned) return cleaned;
  }
  return undefined;
}

function mapLastfmErrorCode(errorNum: number, rawMessage?: string): LastfmProviderError {
  const msg = rawMessage?.trim() || 'Last.fm API returned an error.';
  switch (errorNum) {
    case 6:
      return new LastfmProviderError('USER_NOT_FOUND', 'Last.fm user or parameter was not found.', false, 404);
    case 10:
    case 26:
      return new LastfmProviderError('INVALID_API_KEY', 'Last.fm API key is missing, invalid, or suspended.', false, 502);
    case 17:
      return new LastfmProviderError(
        'PRIVATE_PROFILE',
        'This Last.fm profile has private listening history and cannot be read publicly.',
        false,
        403,
      );
    case 29:
      return new LastfmProviderError(
        'RATE_LIMITED',
        'Last.fm rate limit reached. Please wait a moment and try again.',
        true,
        429,
      );
    case 2:
    case 8:
    case 11:
    case 16:
      return new LastfmProviderError('SERVICE_OFFLINE', `Last.fm service temporarily unavailable: ${msg}`, true, 503);
    default:
      return new LastfmProviderError('UNKNOWN_ERROR', `Last.fm error (${errorNum}): ${msg}`, false, 502);
  }
}

export class HttpLastfmClient implements LastfmProvider {
  private readonly apiKey: string;
  private readonly userAgent: string;
  private readonly fetchImpl: typeof fetch;
  private readonly minIntervalMs: number;
  private readonly requestTimeoutMs: number;
  private readonly maxRetries: number;

  private readonly cache = new Map<string, CacheEntry<unknown>>();
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private lastRequestAt = 0;
  private rateQueue: Promise<void> = Promise.resolve();

  constructor(options: HttpLastfmClientOptions) {
    this.apiKey = options.apiKey;
    this.userAgent = options.userAgent;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.minIntervalMs = options.minIntervalMs ?? 220; // ~4.5 req/s ceiling (< 5 req/s guideline)
    this.requestTimeoutMs = options.requestTimeoutMs ?? 12_000;
    this.maxRetries = options.maxRetries ?? 3;
  }

  private async scheduleRateGate(): Promise<void> {
    const prev = this.rateQueue;
    let release!: () => void;
    this.rateQueue = new Promise<void>((res) => {
      release = res;
    });

    await prev;
    const elapsed = Date.now() - this.lastRequestAt;
    if (elapsed < this.minIntervalMs) {
      await new Promise((r) => setTimeout(r, this.minIntervalMs - elapsed));
    }
    this.lastRequestAt = Date.now();
    release();
  }

  private async requestJson<T>(method: string, params: Record<string, string | number>): Promise<T> {
    if (!this.apiKey) {
      throw new LastfmProviderError(
        'INVALID_API_KEY',
        'Server LASTFM_API_KEY is not configured. Add it to your server .env file.',
        false,
        500,
      );
    }

    const url = new URL(LASTFM_ENDPOINT);
    url.searchParams.set('method', method);
    url.searchParams.set('api_key', this.apiKey);
    url.searchParams.set('format', 'json');
    for (const [key, val] of Object.entries(params)) {
      url.searchParams.set(key, String(val));
    }

    let attempt = 0;
    while (true) {
      attempt += 1;
      await this.scheduleRateGate();

      try {
        const response = await this.fetchImpl(url.toString(), {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'User-Agent': this.userAgent,
          },
          signal: AbortSignal.timeout(this.requestTimeoutMs),
        });

        let body: Record<string, unknown>;
        try {
          body = (await response.json()) as Record<string, unknown>;
        } catch {
          throw new LastfmProviderError('MALFORMED_RESPONSE', 'Last.fm returned invalid JSON.', true, 502);
        }

        if (typeof body.error === 'number') {
          throw mapLastfmErrorCode(body.error, typeof body.message === 'string' ? body.message : undefined);
        }

        if (!response.ok) {
          const retryable = response.status >= 500 || response.status === 429;
          throw new LastfmProviderError(
            response.status === 429 ? 'RATE_LIMITED' : 'SERVICE_OFFLINE',
            `Last.fm HTTP ${response.status}`,
            retryable,
            response.status,
          );
        }

        return body as T;
      } catch (err) {
        const mapped =
          err instanceof LastfmProviderError
            ? err
            : err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')
              ? new LastfmProviderError('NETWORK_TIMEOUT', 'Last.fm request timed out.', true, 504)
              : new LastfmProviderError(
                  'SERVICE_OFFLINE',
                  err instanceof Error ? err.message : 'Network error calling Last.fm.',
                  true,
                  502,
                );

        if (!mapped.retryable || attempt >= this.maxRetries) {
          throw mapped;
        }

        const baseDelay = 350 * 2 ** (attempt - 1);
        const jitter = Math.floor(Math.random() * 200);
        await new Promise((r) => setTimeout(r, baseDelay + jitter));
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

    const existingFlight = this.inFlight.get(cacheKey);
    if (existingFlight) {
      const data = (await existingFlight) as T;
      return { data, cacheHit: false };
    }

    const promise = loader()
      .then((result) => {
        this.cache.set(cacheKey, { value: result, expiresAt: Date.now() + ttlMs });
        return result;
      })
      .finally(() => {
        this.inFlight.delete(cacheKey);
      });

    this.inFlight.set(cacheKey, promise);
    const data = await promise;
    return { data, cacheHit: false };
  }

  async getUserInfo(username: string): Promise<{ profile: UserProfile; cacheHit: boolean }> {
    const norm = username.trim().toLowerCase();
    const { data, cacheHit } = await this.cachedDeduplicated(
      `user.getInfo:${norm}`,
      30 * 60 * 1000,
      false,
      async () => {
        const raw = await this.requestJson<{
          user?: {
            name?: string;
            realname?: string;
            country?: string;
            url?: string;
            playcount?: string;
            registered?: { unixtime?: string };
            image?: LastfmImageNode[];
          };
        }>('user.getInfo', { user: username.trim() });

        if (!raw.user || !raw.user.name) {
          throw new LastfmProviderError('MALFORMED_RESPONSE', 'Missing user payload from user.getInfo.', false, 502);
        }

        const regUnix = Number(raw.user.registered?.unixtime);
        const playcountNum = Number(raw.user.playcount);

        return {
          username: raw.user.name,
          displayName: cleanDisplayName(raw.user.realname, raw.user.name),
          avatarUrl: pickBestImage(raw.user.image),
          country: raw.user.country?.trim() || undefined,
          profileUrl: raw.user.url?.trim() || undefined,
          registeredAt: Number.isFinite(regUnix) && regUnix > 0 ? new Date(regUnix * 1000).toISOString() : undefined,
          playcount: Number.isFinite(playcountNum) ? playcountNum : undefined,
        } satisfies UserProfile;
      },
    );

    return { profile: data, cacheHit };
  }

  private async fetchRecentTracksPage(params: {
    username: string;
    fromUnix: number;
    toUnix: number;
    page: number;
    limit: number;
  }): Promise<RecentTracksPageResult> {
    const raw = await this.requestJson<{
      recenttracks?: {
        track?: unknown;
        '@attr'?: { page?: string; totalPages?: string; total?: string };
      };
    }>('user.getRecentTracks', {
      user: params.username,
      from: params.fromUnix,
      to: params.toUnix,
      page: params.page,
      limit: params.limit,
      extended: 1,
    });

    const root = raw.recenttracks;
    if (!root) {
      throw new LastfmProviderError('MALFORMED_RESPONSE', 'Missing recenttracks in API response.', false, 502);
    }

    const attr = root['@attr'] ?? {};
    const totalPages = Math.max(0, Number(attr.totalPages ?? 0) || 0);
    const totalReported = Math.max(0, Number(attr.total ?? 0) || 0);
    const currentPage = Math.max(1, Number(attr.page ?? params.page) || params.page);

    const rawTracks = Array.isArray(root.track) ? root.track : root.track ? [root.track] : [];
    const scrobbles: Scrobble[] = [];

    for (const item of rawTracks) {
      if (!item || typeof item !== 'object') continue;
      const t = item as Record<string, unknown>;
      const attrNode = (t['@attr'] ?? {}) as Record<string, unknown>;
      const nowPlaying = attrNode.nowplaying === 'true';

      const artistObj = t.artist as Record<string, unknown> | undefined;
      const artistName =
        (typeof artistObj?.name === 'string' && artistObj.name) ||
        (typeof artistObj?.['#text'] === 'string' && artistObj['#text']) ||
        '';
      const artistMbid = typeof artistObj?.mbid === 'string' && artistObj.mbid ? artistObj.mbid : undefined;

      const trackName = typeof t.name === 'string' ? t.name : '';
      const trackMbid = typeof t.mbid === 'string' && t.mbid ? t.mbid : undefined;

      const albumObj = t.album as Record<string, unknown> | undefined;
      const albumName = typeof albumObj?.['#text'] === 'string' ? albumObj['#text'] : undefined;
      const albumMbid = typeof albumObj?.mbid === 'string' && albumObj.mbid ? albumObj.mbid : undefined;

      const dateObj = t.date as Record<string, unknown> | undefined;
      const uts = dateObj?.uts ? Number(dateObj.uts) : undefined;

      const imageUrl = pickBestImage(t.image as LastfmImageNode[] | undefined);
      const loved = t.loved === '1';

      if (!artistName || !trackName) continue;

      scrobbles.push({
        artist: artistName,
        artistMbid,
        track: trackName,
        trackMbid,
        album: albumName || undefined,
        albumMbid,
        timestamp: typeof uts === 'number' && Number.isFinite(uts) ? uts : undefined,
        nowPlaying,
        imageUrl,
        loved,
      });
    }

    return {
      scrobbles,
      page: currentPage,
      totalPages,
      totalReported,
    };
  }

  async getRecentTracksWindow(params: {
    username: string;
    fromUnix: number;
    toUnix: number;
    timezone: string;
    maxPages: number;
    bypassCache?: boolean;
  }): Promise<{ result: RecentTracksIngestionResult; cacheHit: boolean }> {
    const norm = params.username.trim().toLowerCase();
    const cacheKey = `recentTracks:${norm}:${params.fromUnix}:${params.toUnix}:${params.maxPages}`;

    const { data, cacheHit } = await this.cachedDeduplicated(
      cacheKey,
      10 * 60 * 1000,
      Boolean(params.bypassCache),
      async () => {
        const pageLimit = 200;
        const firstPage = await this.fetchRecentTracksPage({
          username: params.username.trim(),
          fromUnix: params.fromUnix,
          toUnix: params.toUnix,
          page: 1,
          limit: pageLimit,
        });

        const allScrobbles: Scrobble[] = [...firstPage.scrobbles];
        let pagesFetched = 1;
        const totalPagesReported = firstPage.totalPages;
        const effectivePagesTarget = Math.min(totalPagesReported, params.maxPages);
        let partialReason: string | undefined;
        let cappedByPageLimit = totalPagesReported > params.maxPages;

        for (let p = 2; p <= effectivePagesTarget; p += 1) {
          try {
            const pageRes = await this.fetchRecentTracksPage({
              username: params.username.trim(),
              fromUnix: params.fromUnix,
              toUnix: params.toUnix,
              page: p,
              limit: pageLimit,
            });
            allScrobbles.push(...pageRes.scrobbles);
            pagesFetched += 1;
          } catch (err) {
            // Preserve fetched subset if mid-pagination transient failure occurs, marking partial explicitly
            if (pagesFetched > 0 && err instanceof LastfmProviderError && err.code !== 'PRIVATE_PROFILE') {
              partialReason = `Pagination stopped at page ${pagesFetched} of ${totalPagesReported} (${err.message}).`;
              cappedByPageLimit = true;
              break;
            }
            throw err;
          }
        }

        const timestamps = allScrobbles
          .filter((s) => !s.nowPlaying && typeof s.timestamp === 'number')
          .map((s) => s.timestamp!);

        const oldestTs = timestamps.length > 0 ? Math.min(...timestamps) : undefined;
        const newestTs = timestamps.length > 0 ? Math.max(...timestamps) : undefined;

        const isComplete =
          !partialReason &&
          (totalPagesReported === 0 || (pagesFetched >= totalPagesReported && !cappedByPageLimit));

        if (!isComplete && !partialReason && cappedByPageLimit) {
          partialReason = `Reached the ${params.maxPages}-page fetch cap (${pagesFetched} of ${totalPagesReported} pages fetched; ~${allScrobbles.length.toLocaleString('en-US')} records). Older scrobbles in this year are excluded unless you load deeper history.`;
        }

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
          totalPagesReported,
          recordsFetched: allScrobbles.length,
          eligibleScrobbles: timestamps.length,
          status: isComplete ? 'complete' : 'partial',
          reason: partialReason,
          cappedByPageLimit,
          pageLimit: params.maxPages,
        };

        return { scrobbles: allScrobbles, coverage };
      },
    );

    return { result: data, cacheHit };
  }

  async getUserTopArtists(
    username: string,
    period: '12month' | 'overall' | '6month' | '3month' | '1month' | '7day' = '12month',
    limit = 100,
  ): Promise<ArtistStat[]> {
    const norm = username.trim().toLowerCase();
    const { data } = await this.cachedDeduplicated(
      `topArtists:${norm}:${period}:${limit}`,
      20 * 60 * 1000,
      false,
      async () => {
        const raw = await this.requestJson<{
          topartists?: {
            artist?: Array<{
              name?: string;
              mbid?: string;
              playcount?: string;
              '@attr'?: { rank?: string };
              image?: LastfmImageNode[];
            }>;
          };
        }>('user.getTopArtists', { user: username.trim(), period, limit });

        const list = Array.isArray(raw.topartists?.artist) ? raw.topartists!.artist! : [];
        const total = list.reduce((s, a) => s + (Number(a.playcount) || 0), 0) || 1;
        return list
          .filter((a) => Boolean(a.name))
          .map((a, idx) => {
            const count = Number(a.playcount) || 0;
            const name = cleanDisplayName(a.name);
            return {
              key: a.mbid ? `mbid:${a.mbid.toLowerCase()}` : `name:${normalizeName(name)}`,
              mbid: a.mbid || undefined,
              name,
              imageUrl: pickBestImage(a.image),
              playcount: count,
              rank: Number(a['@attr']?.rank) || idx + 1,
              share: count / total,
              sourcePeriod: period,
            };
          });
      },
    );
    return data;
  }

  async getUserTopTracks(
    username: string,
    period: '12month' | 'overall' | '6month' | '3month' | '1month' | '7day' = '12month',
    limit = 100,
  ): Promise<TrackStat[]> {
    const norm = username.trim().toLowerCase();
    const { data } = await this.cachedDeduplicated(
      `topTracks:${norm}:${period}:${limit}`,
      20 * 60 * 1000,
      false,
      async () => {
        const raw = await this.requestJson<{
          toptracks?: {
            track?: Array<{
              name?: string;
              mbid?: string;
              playcount?: string;
              artist?: { name?: string };
              '@attr'?: { rank?: string };
              image?: LastfmImageNode[];
            }>;
          };
        }>('user.getTopTracks', { user: username.trim(), period, limit });

        const list = Array.isArray(raw.toptracks?.track) ? raw.toptracks!.track! : [];
        const total = list.reduce((s, t) => s + (Number(t.playcount) || 0), 0) || 1;
        return list
          .filter((t) => Boolean(t.name && t.artist?.name))
          .map((t, idx) => {
            const count = Number(t.playcount) || 0;
            const name = cleanDisplayName(t.name);
            const artistName = cleanDisplayName(t.artist?.name);
            return {
              key: t.mbid ? `mbid:${t.mbid.toLowerCase()}` : `name:${normalizeName(artistName)}::${normalizeName(name)}`,
              mbid: t.mbid || undefined,
              name,
              artistName,
              imageUrl: pickBestImage(t.image),
              playcount: count,
              rank: Number(t['@attr']?.rank) || idx + 1,
              share: count / total,
              sourcePeriod: period,
            };
          });
      },
    );
    return data;
  }

  async getUserTopAlbumsImages(
    username: string,
    period: '12month' | 'overall' = '12month',
    limit = 60,
  ): Promise<Record<string, string | undefined>> {
    const norm = username.trim().toLowerCase();
    const { data } = await this.cachedDeduplicated(
      `topAlbumImages:${norm}:${period}:${limit}`,
      30 * 60 * 1000,
      false,
      async () => {
        const raw = await this.requestJson<{
          topalbums?: {
            album?: Array<{
              artist?: { name?: string };
              image?: LastfmImageNode[];
            }>;
          };
        }>('user.getTopAlbums', { user: username.trim(), period, limit });

        const map: Record<string, string | undefined> = {};
        const albums = Array.isArray(raw.topalbums?.album) ? raw.topalbums!.album! : [];
        for (const al of albums) {
          const artist = al.artist?.name;
          if (!artist) continue;
          const key = normalizeName(artist);
          if (!map[key]) {
            const img = pickBestImage(al.image);
            if (img) map[key] = img;
          }
        }
        return map;
      },
    );
    return data;
  }

  async getArtistTopTags(artistName: string, mbid?: string): Promise<ArtistTagInput> {
    const norm = normalizeName(artistName);
    const { data } = await this.cachedDeduplicated(
      `artistTopTags:${norm}`,
      24 * 60 * 60 * 1000,
      false,
      async () => {
        try {
          const raw = await this.requestJson<{
            toptags?: { tag?: Array<{ name?: string; count?: number | string }> };
          }>('artist.getTopTags', {
            ...(mbid ? { mbid } : { artist: artistName }),
            autocorrect: 1,
          });
          const rawTags = Array.isArray(raw.toptags?.tag) ? raw.toptags!.tag! : [];
          return {
            artistName,
            tags: rawTags
              .filter((t) => typeof t.name === 'string' && t.name.trim().length > 0)
              .map((t) => ({ name: t.name!.trim(), count: Number(t.count) || 0 })),
          };
        } catch {
          return { artistName, tags: [] };
        }
      },
    );
    return data;
  }
}
