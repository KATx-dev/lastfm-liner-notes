import type {
  AlbumStat,
  ArtistStat,
  DataFreshness,
  FetchCoverage,
  Scrobble,
  TrackStat,
  UserProfile,
} from '../types/domain.ts';
import type {
  FirstObservedEntity,
  HourBucket,
  ListeningPersonality,
  Metric,
  PersonalityAxis,
  ReportingPeriod,
  TagWeight,
  WrappedAnalytics,
} from '../types/metrics.ts';
import {
  filterAndDeduplicateScrobbles,
  normalizeAlbumKey,
  normalizeArtistKey,
  normalizeName,
  normalizeTrackKey,
  sanitizeImageUrl,
} from './normalize.ts';
import {
  computeLongestStreak,
  createLocalPartProjector,
  getCalendarYearUtcBounds,
} from './timezone.ts';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const STOP_TAGS = new Set([
  'seen live',
  'favorites',
  'favourite',
  'favorite',
  'under 2000 listeners',
  'all',
  'albums i own',
  'check out',
  'my music',
  'awesome',
  'love',
  'beautiful',
]);

export interface ArtistTagInput {
  artistName: string;
  tags: Array<{ name: string; count: number }>;
}

export interface ComputeWrappedInput {
  profile: UserProfile;
  rawScrobbles: Scrobble[];
  year: number;
  timezone: string;
  coverage: FetchCoverage;
  freshness: DataFreshness;
  artistTags?: ArtistTagInput[];
  artistImageOverrides?: Record<string, string | undefined>;
}

function makeMetric<T>(
  id: string,
  value: T,
  label: string,
  period: ReportingPeriod,
  method: string,
  coverage: FetchCoverage['status'],
  sourceRecordCount: number,
  caveat?: string,
): Metric<T> {
  return {
    id,
    value,
    label,
    period,
    method,
    coverage,
    sourceRecordCount,
    ...(caveat ? { caveat } : {}),
  };
}

interface EntityAccumulator {
  key: string;
  mbid?: string;
  displayCounts: Map<string, number>;
  artistName?: string;
  albumName?: string;
  imageUrl?: string;
  playcount: number;
}

function pickBestDisplayName(displayCounts: Map<string, number>): string {
  let bestName = '';
  let bestCount = -1;
  for (const [name, count] of displayCounts.entries()) {
    if (count > bestCount || (count === bestCount && name < bestName)) {
      bestName = name;
      bestCount = count;
    }
  }
  return bestName;
}

function bumpDisplay(map: Map<string, number>, name: string): void {
  map.set(name, (map.get(name) ?? 0) + 1);
}

export function computeGenreFingerprint(
  topArtists: ArtistStat[],
  artistTags: ArtistTagInput[],
): TagWeight[] {
  if (topArtists.length === 0 || artistTags.length === 0) return [];

  const tagsByArtistNorm = new Map<string, Array<{ name: string; count: number }>>();
  for (const entry of artistTags) {
    tagsByArtistNorm.set(normalizeName(entry.artistName), entry.tags);
  }

  const tagScores = new Map<string, { display: string; score: number; artists: Set<string> }>();

  for (const artist of topArtists) {
    const tags = tagsByArtistNorm.get(normalizeName(artist.name));
    if (!tags || tags.length === 0) continue;

    for (const tag of tags.slice(0, 6)) {
      const normTag = normalizeName(tag.name);
      if (!normTag || STOP_TAGS.has(normTag) || tag.count <= 0) continue;
      const contribution = artist.playcount * (Math.min(tag.count, 100) / 100);
      const existing = tagScores.get(normTag);
      if (existing) {
        existing.score += contribution;
        existing.artists.add(artist.name);
      } else {
        tagScores.set(normTag, {
          display: tag.name.trim(),
          score: contribution,
          artists: new Set([artist.name]),
        });
      }
    }
  }

  const sorted = Array.from(tagScores.values()).sort(
    (a, b) => b.score - a.score || normalizeName(a.display).localeCompare(normalizeName(b.display)),
  );
  const top = sorted.slice(0, 8);
  const totalScore = top.reduce((acc, item) => acc + item.score, 0);

  return top.map((item) => ({
    tag: item.display,
    score: Math.round(item.score * 10) / 10,
    share: totalScore > 0 ? item.score / totalScore : 0,
    contributingArtists: Array.from(item.artists).slice(0, 3),
  }));
}

export function computeListeningPersonality(params: {
  scrobbleCount: number;
  uniqueArtists: number;
  uniqueTracks: number;
  activeDays: number;
  longestStreak: number;
  diversity: number;
  playsPerTrack: number;
  hours: HourBucket[];
  year: number;
}): ListeningPersonality {
  const {
    scrobbleCount,
    uniqueArtists,
    activeDays,
    longestStreak,
    diversity,
    playsPerTrack,
    hours,
    year,
  } = params;

  if (scrobbleCount === 0) {
    return {
      archetype: 'Quiet Archive',
      summary: `No completed scrobbles were recorded in ${year} within this window.`,
      axes: [],
    };
  }

  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const totalDaysInYear = isLeap ? 366 : 365;
  const activeRatio = Math.min(1, activeDays / totalDaysInYear);

  let nightCount = 0;
  let morningCount = 0;
  let afternoonCount = 0;
  let eveningCount = 0;
  for (const h of hours) {
    if (h.hour >= 22 || h.hour <= 4) nightCount += h.count;
    else if (h.hour >= 5 && h.hour <= 11) morningCount += h.count;
    else if (h.hour >= 12 && h.hour <= 17) afternoonCount += h.count;
    else eveningCount += h.count;
  }

  const nightShare = nightCount / scrobbleCount;
  const morningShare = morningCount / scrobbleCount;
  const peakWindow =
    nightShare >= 0.34
      ? 'Night-Owl Listener'
      : morningShare >= 0.32
        ? 'Early-Rotation Listener'
        : afternoonCount >= eveningCount
          ? 'Daylight Rotator'
          : 'Evening Sessionist';

  let archetype = 'Balanced Listener';
  if (diversity >= 0.82 && uniqueArtists >= 40) {
    archetype = nightShare >= 0.34 ? 'Nocturnal Crate-Digger' : 'Wide-Spectrum Explorer';
  } else if (playsPerTrack >= 4.0 || diversity < 0.62) {
    archetype = longestStreak >= 21 ? 'Deep-Loop Devotee' : 'Heavy-Rotation Loyalist';
  } else if (longestStreak >= 30 || activeRatio >= 0.7) {
    archetype = 'Daily Ritualist';
  } else {
    archetype = peakWindow;
  }

  const axes: PersonalityAxis[] = [
    {
      id: 'exploration',
      label: 'Artist Diversity',
      score: Math.round(diversity * 100),
      detail: `Normalized Shannon entropy ${(diversity * 100).toFixed(0)}% across ${uniqueArtists} artists`,
    },
    {
      id: 'replay',
      label: 'Replay Depth',
      score: Math.min(100, Math.round((playsPerTrack / 8) * 100)),
      detail: `${playsPerTrack.toFixed(1)} average scrobbles per unique track`,
    },
    {
      id: 'consistency',
      label: 'Calendar Consistency',
      score: Math.round(activeRatio * 100),
      detail: `${activeDays} active days (${longestStreak}-day longest streak)`,
    },
    {
      id: 'nocturnal',
      label: 'After-Hours Share',
      score: Math.round(nightShare * 100),
      detail: `${Math.round(nightShare * 100)}% of scrobbles logged between 22:00 and 04:59`,
    },
  ];

  const summary = `Classified transparently from diversity (${(diversity * 100).toFixed(0)}%), replay intensity (${playsPerTrack.toFixed(1)}x/track), ${activeDays} active days, and peak listening hours.`;

  return { archetype, summary, axes };
}

export function computeWrappedAnalytics(input: ComputeWrappedInput): WrappedAnalytics {
  const { fromUnix, toUnix, fromIso, toIso, timezone } = getCalendarYearUtcBounds(
    input.year,
    input.timezone,
  );
  const period: ReportingPeriod = { from: fromIso, to: toIso, timezone };
  const periodLabel = `${input.year} (${timezone})`;
  const coverageStatus = input.coverage.status;
  const partialCaveat =
    coverageStatus === 'partial'
      ? input.coverage.reason ??
        `Partial window: fetched ${input.coverage.pagesFetched} pages (${input.coverage.eligibleScrobbles} scrobbles).`
      : undefined;

  const { eligible } = filterAndDeduplicateScrobbles(input.rawScrobbles, fromUnix, toUnix);
  const sourceCount = eligible.length;
  const projectLocal = createLocalPartProjector(timezone);

  const artistAcc = new Map<string, EntityAccumulator>();
  const albumAcc = new Map<string, EntityAccumulator>();
  const trackAcc = new Map<string, EntityAccumulator>();

  const monthlyCounts = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    label: MONTH_LABELS[idx],
    count: 0,
  }));
  const weekdayCounts = Array.from({ length: 7 }, (_, idx) => ({
    weekday: idx,
    label: WEEKDAY_LABELS[idx],
    count: 0,
  }));
  const hourCounts = Array.from({ length: 24 }, (_, idx) => ({
    hour: idx,
    label: `${String(idx).padStart(2, '0')}:00`,
    count: 0,
  }));

  const activeDateKeys = new Set<string>();
  let earliestScrobble: Scrobble | null = null;

  for (const s of eligible) {
    const ts = s.timestamp!;
    if (!earliestScrobble || ts < earliestScrobble.timestamp!) {
      earliestScrobble = s;
    }

    const local = projectLocal(ts);
    if (local.year === input.year && local.month >= 1 && local.month <= 12) {
      monthlyCounts[local.month - 1].count += 1;
    }
    weekdayCounts[local.weekday].count += 1;
    hourCounts[local.hour].count += 1;
    activeDateKeys.add(local.dateKey);

    // Artist accumulation
    const aKey = normalizeArtistKey(s.artist, s.artistMbid);
    let aEntry = artistAcc.get(aKey);
    if (!aEntry) {
      aEntry = {
        key: aKey,
        mbid: s.artistMbid,
        displayCounts: new Map(),
        imageUrl: sanitizeImageUrl(s.imageUrl),
        playcount: 0,
      };
      artistAcc.set(aKey, aEntry);
    }
    aEntry.playcount += 1;
    bumpDisplay(aEntry.displayCounts, s.artist);
    if (!aEntry.imageUrl && s.imageUrl) {
      aEntry.imageUrl = sanitizeImageUrl(s.imageUrl);
    }

    // Track accumulation
    const tKey = normalizeTrackKey(s.artist, s.track, s.trackMbid);
    let tEntry = trackAcc.get(tKey);
    if (!tEntry) {
      tEntry = {
        key: tKey,
        mbid: s.trackMbid,
        displayCounts: new Map(),
        artistName: s.artist,
        albumName: s.album,
        imageUrl: sanitizeImageUrl(s.imageUrl),
        playcount: 0,
      };
      trackAcc.set(tKey, tEntry);
    }
    tEntry.playcount += 1;
    bumpDisplay(tEntry.displayCounts, s.track);
    if (!tEntry.imageUrl && s.imageUrl) {
      tEntry.imageUrl = sanitizeImageUrl(s.imageUrl);
    }

    // Album accumulation (only when album metadata is non-empty)
    if (s.album) {
      const alKey = normalizeAlbumKey(s.artist, s.album, s.albumMbid);
      let alEntry = albumAcc.get(alKey);
      if (!alEntry) {
        alEntry = {
          key: alKey,
          mbid: s.albumMbid,
          displayCounts: new Map(),
          artistName: s.artist,
          imageUrl: sanitizeImageUrl(s.imageUrl),
          playcount: 0,
        };
        albumAcc.set(alKey, alEntry);
      }
      alEntry.playcount += 1;
      bumpDisplay(alEntry.displayCounts, s.album);
      if (!alEntry.imageUrl && s.imageUrl) {
        alEntry.imageUrl = sanitizeImageUrl(s.imageUrl);
      }
    }
  }

  const sortAcc = (a: EntityAccumulator, b: EntityAccumulator) => {
    if (b.playcount !== a.playcount) return b.playcount - a.playcount;
    return normalizeName(pickBestDisplayName(a.displayCounts)).localeCompare(
      normalizeName(pickBestDisplayName(b.displayCounts)),
    );
  };

  const sortedArtists = Array.from(artistAcc.values()).sort(sortAcc);
  const sortedAlbums = Array.from(albumAcc.values()).sort(sortAcc);
  const sortedTracks = Array.from(trackAcc.values()).sort(sortAcc);

  const topArtists: ArtistStat[] = sortedArtists.slice(0, 100).map((item, idx) => {
    const name = pickBestDisplayName(item.displayCounts);
    const overrideImg = sanitizeImageUrl(input.artistImageOverrides?.[normalizeName(name)]);
    return {
      key: item.key,
      mbid: item.mbid,
      name,
      imageUrl: overrideImg ?? item.imageUrl,
      playcount: item.playcount,
      rank: idx + 1,
      share: sourceCount > 0 ? item.playcount / sourceCount : 0,
      sourcePeriod: periodLabel,
    };
  });

  const topAlbums: AlbumStat[] = sortedAlbums.slice(0, 50).map((item, idx) => ({
    key: item.key,
    mbid: item.mbid,
    name: pickBestDisplayName(item.displayCounts),
    artistName: item.artistName ?? 'Unknown Artist',
    imageUrl: item.imageUrl,
    playcount: item.playcount,
    rank: idx + 1,
    share: sourceCount > 0 ? item.playcount / sourceCount : 0,
    sourcePeriod: periodLabel,
  }));

  const topTracks: TrackStat[] = sortedTracks.slice(0, 100).map((item, idx) => ({
    key: item.key,
    mbid: item.mbid,
    name: pickBestDisplayName(item.displayCounts),
    artistName: item.artistName ?? 'Unknown Artist',
    albumName: item.albumName,
    imageUrl: item.imageUrl,
    playcount: item.playcount,
    rank: idx + 1,
    share: sourceCount > 0 ? item.playcount / sourceCount : 0,
    sourcePeriod: periodLabel,
  }));

  const uniqueArtistsCount = sortedArtists.length;
  const uniqueAlbumsCount = sortedAlbums.length;
  const uniqueTracksCount = sortedTracks.length;

  const activeDaysCount = activeDateKeys.size;
  const streak = computeLongestStreak(activeDateKeys);

  const playsPerTrack = uniqueTracksCount > 0 ? sourceCount / uniqueTracksCount : 0;
  const playsPerArtist = uniqueArtistsCount > 0 ? sourceCount / uniqueArtistsCount : 0;

  let diversity = 0;
  if (uniqueArtistsCount > 1 && sourceCount > 0) {
    let entropy = 0;
    for (const a of sortedArtists) {
      const p = a.playcount / sourceCount;
      if (p > 0) {
        entropy -= p * Math.log(p);
      }
    }
    diversity = Math.max(0, Math.min(1, entropy / Math.log(uniqueArtistsCount)));
  }

  const firstObservedArtist: FirstObservedEntity | null = earliestScrobble
    ? {
        name: earliestScrobble.artist,
        observedAt: new Date(earliestScrobble.timestamp! * 1000).toISOString(),
      }
    : null;

  const firstObservedTrack: FirstObservedEntity | null = earliestScrobble
    ? {
        name: earliestScrobble.track,
        artistName: earliestScrobble.artist,
        observedAt: new Date(earliestScrobble.timestamp! * 1000).toISOString(),
      }
    : null;

  const genres = computeGenreFingerprint(topArtists.slice(0, 15), input.artistTags ?? []);
  const personality = computeListeningPersonality({
    scrobbleCount: sourceCount,
    uniqueArtists: uniqueArtistsCount,
    uniqueTracks: uniqueTracksCount,
    activeDays: activeDaysCount,
    longestStreak: streak.days,
    diversity,
    playsPerTrack,
    hours: hourCounts,
    year: input.year,
  });

  const firstObservedCaveat =
    coverageStatus === 'partial'
      ? 'Based on the fetched subset only; earlier tracks in this year were not reached.'
      : 'First appearance within the requested reporting window, not necessarily first-ever listen on Last.fm.';

  return {
    schemaVersion: 'analytics-v1.0',
    year: input.year,
    profile: input.profile,
    coverage: input.coverage,
    freshness: input.freshness,
    metrics: {
      scrobbleCount: makeMetric(
        'scrobbleCount',
        sourceCount,
        'Completed Scrobbles',
        period,
        'eligible_timestamped_scrobble_count',
        coverageStatus,
        sourceCount,
        partialCaveat ?? 'Counts completed scrobble events, not guaranteed full track plays or listening minutes.',
      ),
      uniqueArtists: makeMetric(
        'uniqueArtists',
        uniqueArtistsCount,
        'Unique Artists',
        period,
        'normalized_artist_entity_count',
        coverageStatus,
        sourceCount,
        partialCaveat,
      ),
      uniqueAlbums: makeMetric(
        'uniqueAlbums',
        uniqueAlbumsCount,
        'Unique Albums',
        period,
        'normalized_album_entity_count',
        coverageStatus,
        sourceCount,
        'Excludes scrobbles missing album metadata.',
      ),
      uniqueTracks: makeMetric(
        'uniqueTracks',
        uniqueTracksCount,
        'Unique Tracks',
        period,
        'normalized_track_entity_count',
        coverageStatus,
        sourceCount,
        partialCaveat,
      ),
      topArtists: makeMetric(
        'topArtists',
        topArtists,
        'Top Artists',
        period,
        'scrobble_count_desc_name_asc',
        coverageStatus,
        sourceCount,
        partialCaveat,
      ),
      topAlbums: makeMetric(
        'topAlbums',
        topAlbums,
        'Top Albums',
        period,
        'scrobble_count_desc_name_asc',
        coverageStatus,
        sourceCount,
        partialCaveat,
      ),
      topTracks: makeMetric(
        'topTracks',
        topTracks,
        'Top Tracks',
        period,
        'scrobble_count_desc_name_asc',
        coverageStatus,
        sourceCount,
        partialCaveat,
      ),
      monthlyScrobbles: makeMetric(
        'monthlyScrobbles',
        monthlyCounts,
        'Monthly Scrobbles',
        period,
        'iana_timezone_month_bucket',
        coverageStatus,
        sourceCount,
        partialCaveat,
      ),
      weekdayActivity: makeMetric(
        'weekdayActivity',
        weekdayCounts,
        'Weekday Activity',
        period,
        'iana_timezone_weekday_bucket',
        coverageStatus,
        sourceCount,
        partialCaveat,
      ),
      hourOfDayDistribution: makeMetric(
        'hourOfDayDistribution',
        hourCounts,
        'Hour of Day Distribution',
        period,
        'iana_timezone_hour_bucket',
        coverageStatus,
        sourceCount,
        `Grouped in ${timezone}; timestamps near midnight shift if timezone changes.`,
      ),
      activeDays: makeMetric(
        'activeDays',
        activeDaysCount,
        'Active Listening Days',
        period,
        'distinct_local_calendar_dates',
        coverageStatus,
        sourceCount,
        partialCaveat,
      ),
      longestStreak: makeMetric(
        'longestStreak',
        streak,
        'Longest Active Streak',
        period,
        'consecutive_local_calendar_dates',
        coverageStatus,
        sourceCount,
        partialCaveat,
      ),
      firstObservedArtist: makeMetric(
        'firstObservedArtist',
        firstObservedArtist,
        'First Observed Artist in Window',
        period,
        'min_timestamp_in_fetched_window',
        coverageStatus,
        sourceCount,
        firstObservedCaveat,
      ),
      firstObservedTrack: makeMetric(
        'firstObservedTrack',
        firstObservedTrack,
        'First Observed Track in Window',
        period,
        'min_timestamp_in_fetched_window',
        coverageStatus,
        sourceCount,
        firstObservedCaveat,
      ),
      repeatIntensity: makeMetric(
        'repeatIntensity',
        {
          playsPerTrack: Math.round(playsPerTrack * 100) / 100,
          playsPerArtist: Math.round(playsPerArtist * 100) / 100,
        },
        'Repeat Intensity',
        period,
        'scrobbles_divided_by_unique_entities',
        coverageStatus,
        sourceCount,
        partialCaveat,
      ),
      listeningDiversity: makeMetric(
        'listeningDiversity',
        Math.round(diversity * 1000) / 1000,
        'Artist Diversity Index',
        period,
        'normalized_shannon_entropy_over_artists',
        coverageStatus,
        sourceCount,
        'Custom normalized Shannon entropy (0–1), not an industry-standard index.',
      ),
      genreFingerprint: makeMetric(
        'genreFingerprint',
        genres,
        'Community Tag Fingerprint',
        period,
        'scrobble_weighted_artist_top_tags',
        coverageStatus,
        sourceCount,
        'Derived from community-applied artist.getTopTags weighted by your top-15 artist scrobble counts.',
      ),
      listeningPersonality: makeMetric(
        'listeningPersonality',
        personality,
        'Listening Personality',
        period,
        'deterministic_4_axis_threshold_classifier',
        coverageStatus,
        sourceCount,
        'Rule-based summary derived from your deterministic diversity, replay, cadence, and hour metrics.',
      ),
    },
  };
}
