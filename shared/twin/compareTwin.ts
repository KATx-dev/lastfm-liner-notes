import type { ArtistStat, TrackStat } from '../types/domain.ts';
import type { TwinComparison } from '../types/twin.ts';
import { normalizeName } from '../analytics/normalize.ts';

export interface TwinInputUser {
  username: string;
  displayName?: string;
  avatarUrl?: string;
  scrobbleCount: number;
  topArtists: ArtistStat[];
  topTracks: TrackStat[];
}

export const TWIN_FORMULA_VERSION = 'twin-v1.0' as const;
export const MIN_SHARED_FOR_SPEARMAN = 5;
export const MATCH_SCORE_THRESHOLD_PERCENT = 12;
export const MATCH_MIN_SHARED_ARTISTS = 2;

function getArtistMatchKey(a: ArtistStat): string {
  if (a.mbid && a.mbid.trim()) return `mbid:${a.mbid.trim().toLowerCase()}`;
  return `name:${normalizeName(a.name)}`;
}

function getTrackMatchKey(t: TrackStat): string {
  if (t.mbid && t.mbid.trim()) return `mbid:${t.mbid.trim().toLowerCase()}`;
  return `name:${normalizeName(t.artistName)}::${normalizeName(t.name)}`;
}

function computeAverageRanks(values: number[]): number[] {
  const indexed = values.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v);
  const ranks = new Array<number>(values.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) {
      j += 1;
    }
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k += 1) {
      ranks[indexed[k].i] = avgRank;
    }
    i = j + 1;
  }
  return ranks;
}

/**
 * Computes Spearman rank correlation in [-1, 1] and rescales to [0, 1].
 * Returns null if fewer than MIN_SHARED_FOR_SPEARMAN shared items exist or variance is zero.
 */
function computeSharedSpearmanRescaled(pairs: Array<{ a: number; b: number }>): number | null {
  if (pairs.length < MIN_SHARED_FOR_SPEARMAN) return null;

  const ranksA = computeAverageRanks(pairs.map((p) => p.a));
  const ranksB = computeAverageRanks(pairs.map((p) => p.b));
  const n = pairs.length;
  const meanA = ranksA.reduce((s, r) => s + r, 0) / n;
  const meanB = ranksB.reduce((s, r) => s + r, 0) / n;

  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < n; i += 1) {
    const da = ranksA[i] - meanA;
    const db = ranksB[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }

  if (denA === 0 || denB === 0) return null;
  const rho = Math.max(-1, Math.min(1, num / Math.sqrt(denA * denB)));
  return (rho + 1) / 2;
}

function computeWeightedJaccard(
  mapA: Map<string, number>,
  mapB: Map<string, number>,
): number {
  const keys = new Set([...mapA.keys(), ...mapB.keys()]);
  if (keys.size === 0) return 0;

  let minSum = 0;
  let maxSum = 0;
  for (const key of keys) {
    const va = mapA.get(key) ?? 0;
    const vb = mapB.get(key) ?? 0;
    minSum += Math.min(va, vb);
    maxSum += Math.max(va, vb);
  }
  return maxSum > 0 ? minSum / maxSum : 0;
}

/**
 * Symmetric, deterministic taste comparison (`twin-v1.0`).
 * `compareListeningTwins(A, B).overallScorePercent === compareListeningTwins(B, A).overallScorePercent`.
 */
export function compareListeningTwins(
  userA: TwinInputUser,
  userB: TwinInputUser,
  periodLabel: string,
): TwinComparison {
  const artistMapA = new Map<string, { name: string; count: number; share: number }>();
  const artistMapB = new Map<string, { name: string; count: number; share: number }>();

  const totalArtistA = userA.topArtists.reduce((s, a) => s + a.playcount, 0) || 1;
  const totalArtistB = userB.topArtists.reduce((s, a) => s + a.playcount, 0) || 1;

  for (const a of userA.topArtists) {
    const key = getArtistMatchKey(a);
    const prev = artistMapA.get(key);
    const count = (prev?.count ?? 0) + a.playcount;
    artistMapA.set(key, { name: prev?.name ?? a.name, count, share: count / totalArtistA });
  }
  for (const a of userB.topArtists) {
    const key = getArtistMatchKey(a);
    const prev = artistMapB.get(key);
    const count = (prev?.count ?? 0) + a.playcount;
    artistMapB.set(key, { name: prev?.name ?? a.name, count, share: count / totalArtistB });
  }

  // Secondary name fallback map when one user has MBID and another lacks MBID
  const artistNameToKeyB = new Map<string, string>();
  for (const [keyB, valB] of artistMapB.entries()) {
    artistNameToKeyB.set(normalizeName(valB.name), keyB);
  }

  const canonicalKeyB = (keyA: string, nameA: string): string => {
    if (artistMapB.has(keyA)) return keyA;
    const byName = artistNameToKeyB.get(normalizeName(nameA));
    return byName ?? keyA;
  };

  const normArtistShareA = new Map<string, number>();
  const normArtistShareB = new Map<string, number>();
  const unifiedArtistNames = new Map<string, string>();

  for (const [, vA] of artistMapA.entries()) {
    const unified = normalizeName(vA.name);
    normArtistShareA.set(unified, (normArtistShareA.get(unified) ?? 0) + vA.share);
    unifiedArtistNames.set(unified, vA.name);
  }
  for (const [, vB] of artistMapB.entries()) {
    const unified = normalizeName(vB.name);
    normArtistShareB.set(unified, (normArtistShareB.get(unified) ?? 0) + vB.share);
    if (!unifiedArtistNames.has(unified)) unifiedArtistNames.set(unified, vB.name);
  }

  const allArtists = new Set([...normArtistShareA.keys(), ...normArtistShareB.keys()]);
  const sharedArtistKeys = Array.from(allArtists).filter(
    (k) => normArtistShareA.has(k) && normArtistShareB.has(k),
  );

  const artistJaccard = allArtists.size > 0 ? sharedArtistKeys.length / allArtists.size : 0;
  const weightedArtistOverlap = computeWeightedJaccard(normArtistShareA, normArtistShareB);

  // Track comparison (always scoped by artist::track so same titles by different artists never collide)
  const trackShareA = new Map<string, number>();
  const trackShareB = new Map<string, number>();
  const trackMeta = new Map<string, { name: string; artistName: string; countA: number; countB: number }>();

  const totalTrackA = userA.topTracks.reduce((s, t) => s + t.playcount, 0) || 1;
  const totalTrackB = userB.topTracks.reduce((s, t) => s + t.playcount, 0) || 1;

  for (const t of userA.topTracks) {
    const unified = `${normalizeName(t.artistName)}::${normalizeName(t.name)}`;
    trackShareA.set(unified, (trackShareA.get(unified) ?? 0) + t.playcount / totalTrackA);
    const existing = trackMeta.get(unified);
    trackMeta.set(unified, {
      name: existing?.name ?? t.name,
      artistName: existing?.artistName ?? t.artistName,
      countA: (existing?.countA ?? 0) + t.playcount,
      countB: existing?.countB ?? 0,
    });
  }
  for (const t of userB.topTracks) {
    const unified = `${normalizeName(t.artistName)}::${normalizeName(t.name)}`;
    trackShareB.set(unified, (trackShareB.get(unified) ?? 0) + t.playcount / totalTrackB);
    const existing = trackMeta.get(unified);
    trackMeta.set(unified, {
      name: existing?.name ?? t.name,
      artistName: existing?.artistName ?? t.artistName,
      countA: existing?.countA ?? 0,
      countB: (existing?.countB ?? 0) + t.playcount,
    });
  }

  const allTracks = new Set([...trackShareA.keys(), ...trackShareB.keys()]);
  const sharedTrackKeys = Array.from(allTracks).filter((k) => trackShareA.has(k) && trackShareB.has(k));
  const trackJaccard = allTracks.size > 0 ? sharedTrackKeys.length / allTracks.size : 0;
  const weightedTrackOverlap = computeWeightedJaccard(trackShareA, trackShareB);

  // Shared artist counts & Spearman rank similarity
  const artistCountByUnifiedA = new Map<string, number>();
  const artistCountByUnifiedB = new Map<string, number>();
  for (const vA of artistMapA.values()) {
    const u = normalizeName(vA.name);
    artistCountByUnifiedA.set(u, (artistCountByUnifiedA.get(u) ?? 0) + vA.count);
  }
  for (const vB of artistMapB.values()) {
    const u = normalizeName(vB.name);
    artistCountByUnifiedB.set(u, (artistCountByUnifiedB.get(u) ?? 0) + vB.count);
  }

  const sharedPairs = sharedArtistKeys.map((k) => ({
    key: k,
    a: artistCountByUnifiedA.get(k) ?? 0,
    b: artistCountByUnifiedB.get(k) ?? 0,
  }));
  const rankSimilarity = computeSharedSpearmanRescaled(sharedPairs);

  // Combined score (50% artist, 35% track, 15% rank similarity; renormalize if rank omitted)
  const artistCombined = 0.65 * weightedArtistOverlap + 0.35 * artistJaccard;
  const trackCombined = 0.65 * weightedTrackOverlap + 0.35 * trackJaccard;

  const omittedComponents: string[] = [];
  let weightsUsed = { artist: 0.5, track: 0.35, rank: 0.15 };
  let rawCombined = 0;

  if (rankSimilarity === null) {
    omittedComponents.push(
      `rankSimilarity (requires >= ${MIN_SHARED_FOR_SPEARMAN} shared artists; found ${sharedArtistKeys.length})`,
    );
    const wA = 0.5 / 0.85;
    const wT = 0.35 / 0.85;
    weightsUsed = {
      artist: Math.round(wA * 1000) / 1000,
      track: Math.round(wT * 1000) / 1000,
      rank: 0,
    };
    rawCombined = wA * artistCombined + wT * trackCombined;
  } else {
    rawCombined = 0.5 * artistCombined + 0.35 * trackCombined + 0.15 * rankSimilarity;
  }

  // Silence unused helper warnings cleanly while keeping MBID helper exported/available
  void canonicalKeyB;
  void getTrackMatchKey;

  const overallScorePercent = Math.max(0, Math.min(100, Math.round(rawCombined * 100)));

  const minArtists = Math.min(artistCountByUnifiedA.size, artistCountByUnifiedB.size);
  const minScrobbles = Math.min(userA.scrobbleCount, userB.scrobbleCount);
  let confidence: 'low' | 'medium' | 'high' = 'high';
  let confidenceReason = 'Both profiles have substantial artist and scrobble coverage in this window.';
  if (minArtists < 15 || minScrobbles < 100) {
    confidence = 'low';
    confidenceReason =
      'Sparse sample on at least one profile (< 15 artists or < 100 scrobbles), so overlap percentages are volatile.';
  } else if (minArtists < 40 || minScrobbles < 400) {
    confidence = 'medium';
    confidenceReason = 'Moderate sample size across both profiles in this period.';
  }

  // Strongest shared artist (maximizes geometric mean of normalized play shares)
  let strongestSharedArtist: TwinComparison['strongestSharedArtist'] = null;
  let strongestScore = -1;
  for (const k of sharedArtistKeys) {
    const sA = normArtistShareA.get(k) ?? 0;
    const sB = normArtistShareB.get(k) ?? 0;
    const geo = Math.sqrt(sA * sB);
    const name = unifiedArtistNames.get(k) ?? k;
    if (
      geo > strongestScore ||
      (geo === strongestScore && strongestSharedArtist && name < strongestSharedArtist.name)
    ) {
      strongestScore = geo;
      strongestSharedArtist = {
        name,
        userAShare: Math.round(sA * 1000) / 1000,
        userBShare: Math.round(sB * 1000) / 1000,
      };
    }
  }

  const sharedArtists = sharedArtistKeys
    .map((k) => ({
      name: unifiedArtistNames.get(k) ?? k,
      userACount: artistCountByUnifiedA.get(k) ?? 0,
      userBCount: artistCountByUnifiedB.get(k) ?? 0,
    }))
    .sort((x, y) => y.userACount + y.userBCount - (x.userACount + x.userBCount) || x.name.localeCompare(y.name))
    .slice(0, 6);

  const sharedTracks = sharedTrackKeys
    .map((k) => {
      const m = trackMeta.get(k)!;
      return {
        name: m.name,
        artistName: m.artistName,
        userACount: m.countA,
        userBCount: m.countB,
      };
    })
    .sort((x, y) => y.userACount + y.userBCount - (x.userACount + x.userBCount) || x.name.localeCompare(y.name))
    .slice(0, 5);

  const distinctiveForA = Array.from(normArtistShareA.entries())
    .filter(([k]) => !normArtistShareB.has(k))
    .map(([k, share]) => ({
      name: unifiedArtistNames.get(k) ?? k,
      count: artistCountByUnifiedA.get(k) ?? 0,
      share: Math.round(share * 1000) / 1000,
    }))
    .sort((x, y) => y.share - x.share || x.name.localeCompare(y.name))
    .slice(0, 4);

  const distinctiveForB = Array.from(normArtistShareB.entries())
    .filter(([k]) => !normArtistShareA.has(k))
    .map(([k, share]) => ({
      name: unifiedArtistNames.get(k) ?? k,
      count: artistCountByUnifiedB.get(k) ?? 0,
      share: Math.round(share * 1000) / 1000,
    }))
    .sort((x, y) => y.share - x.share || x.name.localeCompare(y.name))
    .slice(0, 4);

  const explanation =
    sharedArtistKeys.length > 0
      ? `Computed with ${TWIN_FORMULA_VERSION} using ${Math.round(weightsUsed.artist * 100)}% artist overlap, ${Math.round(weightsUsed.track * 100)}% track overlap${weightsUsed.rank > 0 ? `, and ${Math.round(weightsUsed.rank * 100)}% rank correlation` : ''}. Found ${sharedArtistKeys.length} shared artists and ${sharedTrackKeys.length} shared tracks in this sample.`
      : `Computed with ${TWIN_FORMULA_VERSION}. No overlapping artists or tracks were found in the top-${userA.topArtists.length}/${userB.topArtists.length} artist samples for ${periodLabel}.`;

  return {
    formulaVersion: TWIN_FORMULA_VERSION,
    periodLabel,
    overallScorePercent,
    confidence,
    confidenceReason,
    userA: {
      username: userA.username,
      displayName: userA.displayName,
      avatarUrl: userA.avatarUrl,
      sampleArtistCount: artistCountByUnifiedA.size,
      sampleTrackCount: trackShareA.size,
      sampleScrobbleCount: userA.scrobbleCount,
    },
    userB: {
      username: userB.username,
      displayName: userB.displayName,
      avatarUrl: userB.avatarUrl,
      sampleArtistCount: artistCountByUnifiedB.size,
      sampleTrackCount: trackShareB.size,
      sampleScrobbleCount: userB.scrobbleCount,
    },
    components: {
      artistJaccard: Math.round(artistJaccard * 1000) / 1000,
      weightedArtistOverlap: Math.round(weightedArtistOverlap * 1000) / 1000,
      trackJaccard: Math.round(trackJaccard * 1000) / 1000,
      weightedTrackOverlap: Math.round(weightedTrackOverlap * 1000) / 1000,
      rankSimilarity: rankSimilarity === null ? null : Math.round(rankSimilarity * 1000) / 1000,
      weightsUsed,
      omittedComponents,
    },
    strongestSharedArtist,
    sharedArtists,
    sharedTracks,
    distinctiveForA,
    distinctiveForB,
    explanation,
  };
}

export function isQualifiedTwinMatch(comparison: TwinComparison): boolean {
  return (
    comparison.overallScorePercent >= MATCH_SCORE_THRESHOLD_PERCENT &&
    comparison.sharedArtists.length >= MATCH_MIN_SHARED_ARTISTS
  );
}
