import type { WrappedAnalytics } from '../types/metrics.ts';
import type { SlideId, SlideNarrative, StoryNarration } from '../types/story.ts';
import type { TwinSearchResult } from '../types/twin.ts';

function formatCount(n: number): string {
  return n.toLocaleString('en-US');
}

export function buildDeterministicNarration(
  analytics: WrappedAnalytics,
  twinResult?: TwinSearchResult | null,
): StoryNarration {
  const { year, profile, coverage, metrics } = analytics;
  const total = metrics.scrobbleCount.value;
  const activeDays = metrics.activeDays.value;
  const streak = metrics.longestStreak.value;
  const topArtist = metrics.topArtists.value[0];
  const runnerUpArtist = metrics.topArtists.value[1];
  const topTrack = metrics.topTracks.value[0];
  const topAlbum = metrics.topAlbums.value[0];
  const topGenre = metrics.genreFingerprint.value[0];
  const personality = metrics.listeningPersonality.value;
  const months = metrics.monthlyScrobbles.value;
  const peakMonth = [...months].sort((a, b) => b.count - a.count)[0];
  const peakHour = [...metrics.hourOfDayDistribution.value].sort((a, b) => b.count - a.count)[0];

  const partialSuffix =
    coverage.status === 'partial'
      ? ` (based on ${formatCount(total)} fetched scrobbles in this partial window)`
      : '';

  const slides: Record<SlideId, SlideNarrative> = {
    opening: {
      headline: `${profile.displayName || profile.username}, ${year} in Liner Notes`,
      body: `Compiled from ${formatCount(total)} completed scrobbles in ${metrics.scrobbleCount.period.timezone}${partialSuffix}.`,
      supportingMetricIds: ['scrobbleCount'],
      tone: 'editorial',
      caveat: coverage.status === 'partial' ? coverage.reason : undefined,
    },
    scale: {
      headline:
        total > 0
          ? `${formatCount(total)} scrobbles across ${activeDays} days`
          : `No completed scrobbles found for ${year}`,
      body:
        streak.days > 1
          ? `You spun tracks on ${activeDays} calendar days, including a ${streak.days}-day streak${streak.startDate && streak.endDate ? ` from ${streak.startDate} to ${streak.endDate}` : ''}.`
          : `Across ${metrics.uniqueArtists.value} artists and ${metrics.uniqueTracks.value} tracks in this window.`,
      supportingMetricIds: ['scrobbleCount', 'activeDays', 'longestStreak', 'uniqueArtists', 'uniqueTracks'],
      tone: 'editorial',
    },
    topArtist: {
      headline: topArtist ? `${topArtist.name} led your rotation` : 'No top artist in this window',
      body: topArtist
        ? `${topArtist.name} logged ${formatCount(topArtist.playcount)} scrobbles (${Math.round(topArtist.share * 100)}% of your window)${runnerUpArtist ? `, ahead of ${runnerUpArtist.name} at ${formatCount(runnerUpArtist.playcount)}.` : '.'}`
        : 'Try another year or verify your Last.fm scrobble history.',
      supportingMetricIds: ['topArtists', 'scrobbleCount'],
      tone: 'playful',
    },
    topTracks: {
      headline: topTrack ? `"${topTrack.name}" stayed on repeat` : 'No top tracks recorded',
      body: topTrack
        ? `${topTrack.artistName}'s track led with ${formatCount(topTrack.playcount)} plays${topAlbum ? `, while ${topAlbum.name} topped your albums (${formatCount(topAlbum.playcount)} plays).` : '.'}`
        : 'No completed track plays were found in this range.',
      supportingMetricIds: ['topTracks', 'topAlbums', 'repeatIntensity'],
      tone: 'editorial',
    },
    genres: {
      headline: topGenre ? `${topGenre.tag} anchored your sound` : 'Community tags unavailable',
      body: topGenre
        ? `Weighted across your top artists' Last.fm community tags, ${topGenre.tag} led with ${Math.round(topGenre.share * 100)}% tag share.`
        : 'Not enough community artist tags were available to build a genre fingerprint.',
      supportingMetricIds: ['genreFingerprint'],
      tone: 'reflective',
      caveat: metrics.genreFingerprint.caveat,
    },
    timeline: {
      headline:
        peakMonth && peakMonth.count > 0
          ? `${peakMonth.label} was your loudest month`
          : 'Your year in motion',
      body:
        peakMonth && peakMonth.count > 0
          ? `${peakMonth.label} reached ${formatCount(peakMonth.count)} scrobbles, with peak activity around ${peakHour?.label ?? '00:00'} (${metrics.hourOfDayDistribution.period.timezone}).`
          : 'Monthly distribution reflects zero completed scrobbles in this window.',
      supportingMetricIds: ['monthlyScrobbles', 'hourOfDayDistribution'],
      tone: 'reflective',
    },
    personality: {
      headline: personality.archetype,
      body: personality.summary,
      supportingMetricIds: ['listeningPersonality', 'listeningDiversity', 'repeatIntensity', 'activeDays'],
      tone: 'editorial',
    },
    twin: twinResult?.match
      ? {
          headline: `${twinResult.match.overallScorePercent}% overlap with ${twinResult.match.userB.username}`,
          body: twinResult.match.strongestSharedArtist
            ? `You share ${twinResult.match.sharedArtists.length} artists in this sample, anchored by ${twinResult.match.strongestSharedArtist.name}.`
            : twinResult.match.explanation,
          supportingMetricIds: ['topArtists', 'topTracks'],
          tone: 'playful',
        }
      : {
          headline:
            twinResult?.status === 'pending_early_tester'
              ? `Listener #${twinResult.userIndex} in the early pool`
              : 'Your taste stands apart so far',
          body:
            twinResult?.message ??
            'Compare with another public Last.fm listener or revisit your personal link as more Wrappeds are tallied.',
          supportingMetricIds: ['topArtists', 'uniqueArtists'],
          tone: 'reflective',
        },
    share: {
      headline: `${profile.displayName || profile.username}'s ${year} Liner Card`,
      body: `${formatCount(total)} scrobbles • ${metrics.uniqueArtists.value} artists • ${personality.archetype}.`,
      supportingMetricIds: ['scrobbleCount', 'uniqueArtists', 'listeningPersonality'],
      tone: 'editorial',
      caveat: coverage.status === 'partial' ? 'Partial history window' : undefined,
    },
  };

  return {
    source: 'deterministic-fallback',
    generatedAt: new Date().toISOString(),
    slides,
  };
}
