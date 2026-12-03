import type {
  ArtistStat,
  FetchCoverage,
  LastfmErrorCode,
  Scrobble,
  TrackStat,
  UserProfile,
} from '../../../shared/types/domain.ts';
import type { ArtistTagInput } from '../../../shared/analytics/computeWrapped.ts';

export class LastfmProviderError extends Error {
  readonly code: LastfmErrorCode;
  readonly retryable: boolean;
  readonly httpStatus: number;

  constructor(code: LastfmErrorCode, message: string, retryable = false, httpStatus = 502) {
    super(message);
    this.name = 'LastfmProviderError';
    this.code = code;
    this.retryable = retryable;
    this.httpStatus = httpStatus;
  }
}

export interface RecentTracksPageResult {
  scrobbles: Scrobble[];
  page: number;
  totalPages: number;
  totalReported: number;
}

export interface RecentTracksIngestionResult {
  scrobbles: Scrobble[];
  coverage: FetchCoverage;
}

export interface LastfmProvider {
  getUserInfo(username: string): Promise<{ profile: UserProfile; cacheHit: boolean }>;
  getRecentTracksWindow(params: {
    username: string;
    fromUnix: number;
    toUnix: number;
    timezone: string;
    maxPages: number;
    bypassCache?: boolean;
  }): Promise<{ result: RecentTracksIngestionResult; cacheHit: boolean }>;
  getUserTopArtists(
    username: string,
    period?: '12month' | 'overall' | '6month' | '3month' | '1month' | '7day',
    limit?: number,
  ): Promise<ArtistStat[]>;
  getUserTopTracks(
    username: string,
    period?: '12month' | 'overall' | '6month' | '3month' | '1month' | '7day',
    limit?: number,
  ): Promise<TrackStat[]>;
  getUserTopAlbumsImages(
    username: string,
    period?: '12month' | 'overall',
    limit?: number,
  ): Promise<Record<string, string | undefined>>;
  getArtistTopTags(artistName: string, mbid?: string): Promise<ArtistTagInput>;
}
