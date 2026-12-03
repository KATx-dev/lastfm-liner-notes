export type CoverageStatus = 'complete' | 'partial' | 'unknown';

export interface UserProfile {
  username: string;
  displayName?: string;
  avatarUrl?: string;
  country?: string;
  registeredAt?: string;
  profileUrl?: string;
  playcount?: number;
}

export interface Scrobble {
  artist: string;
  artistMbid?: string;
  track: string;
  trackMbid?: string;
  album?: string;
  albumMbid?: string;
  /** UTC Unix timestamp in seconds; undefined when nowPlaying is true. */
  timestamp?: number;
  nowPlaying: boolean;
  imageUrl?: string;
  loved?: boolean;
}

export interface ArtistStat {
  key: string;
  mbid?: string;
  name: string;
  imageUrl?: string;
  playcount: number;
  rank: number;
  share: number;
  sourcePeriod: string;
}

export interface AlbumStat {
  key: string;
  mbid?: string;
  name: string;
  artistName: string;
  imageUrl?: string;
  playcount: number;
  rank: number;
  share: number;
  sourcePeriod: string;
}

export interface TrackStat {
  key: string;
  mbid?: string;
  name: string;
  artistName: string;
  albumName?: string;
  imageUrl?: string;
  playcount: number;
  rank: number;
  share: number;
  sourcePeriod: string;
}

export interface FetchCoverage {
  requestedRange: {
    from: string;
    to: string;
    timezone: string;
  };
  fetchedRange?: {
    oldestTimestamp?: string;
    newestTimestamp?: string;
  };
  pagesFetched: number;
  totalPagesReported: number;
  recordsFetched: number;
  eligibleScrobbles: number;
  status: CoverageStatus;
  reason?: string;
  cappedByPageLimit: boolean;
  pageLimit: number;
}

export interface DataFreshness {
  fetchedAt: string;
  cacheHit: boolean;
  staleAfter: string;
}

export type LastfmErrorCode =
  | 'INVALID_USERNAME'
  | 'USER_NOT_FOUND'
  | 'PRIVATE_PROFILE'
  | 'INVALID_API_KEY'
  | 'RATE_LIMITED'
  | 'NETWORK_TIMEOUT'
  | 'MALFORMED_RESPONSE'
  | 'EMPTY_HISTORY'
  | 'SERVICE_OFFLINE'
  | 'UNKNOWN_ERROR';

export interface ApiErrorPayload {
  code: LastfmErrorCode;
  message: string;
  retryable: boolean;
}
