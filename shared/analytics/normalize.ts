import type { Scrobble } from '../types/domain.ts';

/**
 * Known Last.fm default white-star placeholder image hash returned when artist images are unavailable.
 */
const LASTFM_PLACEHOLDER_HASH = '2a96cbd8b46e442fc41c2b86b821562f';

export function sanitizeImageUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed || trimmed.includes(LASTFM_PLACEHOLDER_HASH)) {
    return undefined;
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

export function normalizeName(raw: string): string {
  return raw
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function cleanDisplayName(raw?: string | null, fallback = 'Unknown'): string {
  if (!raw) return fallback;
  const cleaned = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
  return cleaned.length > 0 ? cleaned : fallback;
}

/**
 * Strips common parenthetical remaster/live/deluxe qualifiers ONLY for secondary display or
 * optional matching hints; primary keys preserve distinct versions conservatively unless MBID matches.
 */
export function normalizeArtistKey(artistName: string, mbid?: string): string {
  const cleanMbid = mbid?.trim();
  if (cleanMbid) return `mbid:${cleanMbid.toLowerCase()}`;
  return `name:${normalizeName(artistName)}`;
}

export function normalizeTrackKey(artistName: string, trackName: string, mbid?: string): string {
  const cleanMbid = mbid?.trim();
  if (cleanMbid) return `mbid:${cleanMbid.toLowerCase()}`;
  return `name:${normalizeName(artistName)}::${normalizeName(trackName)}`;
}

export function normalizeAlbumKey(artistName: string, albumName: string, mbid?: string): string {
  const cleanMbid = mbid?.trim();
  if (cleanMbid) return `mbid:${cleanMbid.toLowerCase()}`;
  return `name:${normalizeName(artistName)}::${normalizeName(albumName)}`;
}

/**
 * Filters out `nowPlaying` and invalid timestamps, restricts to `[fromUnix, toUnix)`,
 * and deduplicates exact pagination-overlap records `(timestamp, normalizedArtist, normalizedTrack)`.
 * Legitimate back-to-back repeats have distinct Last.fm scrobble timestamps and are preserved.
 */
export function filterAndDeduplicateScrobbles(
  rawScrobbles: Scrobble[],
  fromUnix: number,
  toUnix: number,
): { eligible: Scrobble[]; droppedNowPlaying: number; droppedDuplicates: number; droppedOutOfRange: number } {
  const seenTuples = new Set<string>();
  const eligible: Scrobble[] = [];
  let droppedNowPlaying = 0;
  let droppedDuplicates = 0;
  let droppedOutOfRange = 0;

  for (const s of rawScrobbles) {
    if (s.nowPlaying || typeof s.timestamp !== 'number' || !Number.isFinite(s.timestamp)) {
      droppedNowPlaying += 1;
      continue;
    }

    if (s.timestamp < fromUnix || s.timestamp >= toUnix) {
      droppedOutOfRange += 1;
      continue;
    }

    const artistNorm = normalizeName(s.artist);
    const trackNorm = normalizeName(s.track);
    if (!artistNorm || !trackNorm) {
      droppedOutOfRange += 1;
      continue;
    }

    const dedupeTuple = `${s.timestamp}|${artistNorm}|${trackNorm}`;
    if (seenTuples.has(dedupeTuple)) {
      droppedDuplicates += 1;
      continue;
    }
    seenTuples.add(dedupeTuple);

    eligible.push({
      ...s,
      artist: cleanDisplayName(s.artist),
      track: cleanDisplayName(s.track),
      album: s.album ? cleanDisplayName(s.album, '') || undefined : undefined,
      imageUrl: sanitizeImageUrl(s.imageUrl),
    });
  }

  return { eligible, droppedNowPlaying, droppedDuplicates, droppedOutOfRange };
}
