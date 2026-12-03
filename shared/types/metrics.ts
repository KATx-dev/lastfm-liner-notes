import type {
  AlbumStat,
  ArtistStat,
  CoverageStatus,
  DataFreshness,
  FetchCoverage,
  TrackStat,
  UserProfile,
} from './domain.ts';

export interface ReportingPeriod {
  from: string;
  to: string;
  timezone: string;
}

export interface Metric<T> {
  id: string;
  value: T;
  label: string;
  period: ReportingPeriod;
  method: string;
  coverage: CoverageStatus;
  sourceRecordCount: number;
  caveat?: string;
}

export interface MonthlyScrobbleBucket {
  /** 1..12 */
  month: number;
  label: string;
  count: number;
}

export interface WeekdayBucket {
  /** 0 (Sun) .. 6 (Sat) */
  weekday: number;
  label: string;
  count: number;
}

export interface HourBucket {
  /** 0 .. 23 */
  hour: number;
  label: string;
  count: number;
}

export interface FirstObservedEntity {
  name: string;
  artistName?: string;
  observedAt: string;
}

export interface TagWeight {
  tag: string;
  score: number;
  share: number;
  contributingArtists: string[];
}

export interface PersonalityAxis {
  id: string;
  label: string;
  score: number;
  detail: string;
}

export interface ListeningPersonality {
  archetype: string;
  summary: string;
  axes: PersonalityAxis[];
}

export interface WrappedAnalytics {
  schemaVersion: 'analytics-v1.0';
  year: number;
  profile: UserProfile;
  coverage: FetchCoverage;
  freshness: DataFreshness;
  metrics: {
    scrobbleCount: Metric<number>;
    uniqueArtists: Metric<number>;
    uniqueAlbums: Metric<number>;
    uniqueTracks: Metric<number>;
    topArtists: Metric<ArtistStat[]>;
    topAlbums: Metric<AlbumStat[]>;
    topTracks: Metric<TrackStat[]>;
    monthlyScrobbles: Metric<MonthlyScrobbleBucket[]>;
    weekdayActivity: Metric<WeekdayBucket[]>;
    hourOfDayDistribution: Metric<HourBucket[]>;
    activeDays: Metric<number>;
    longestStreak: Metric<{ days: number; startDate?: string; endDate?: string }>;
    firstObservedArtist: Metric<FirstObservedEntity | null>;
    firstObservedTrack: Metric<FirstObservedEntity | null>;
    repeatIntensity: Metric<{ playsPerTrack: number; playsPerArtist: number }>;
    listeningDiversity: Metric<number>;
    genreFingerprint: Metric<TagWeight[]>;
    listeningPersonality: Metric<ListeningPersonality>;
  };
}
