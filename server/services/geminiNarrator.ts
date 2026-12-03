import { GoogleGenAI, Type } from '@google/genai';
import type { WrappedAnalytics } from '../../shared/types/metrics.ts';
import type { StoryNarration } from '../../shared/types/story.ts';
import type { TwinSearchResult } from '../../shared/types/twin.ts';
import { buildDeterministicNarration } from '../../shared/storytelling/fallbackNarrator.ts';
import { SLIDE_IDS, validateAndMergeNarration } from '../../shared/storytelling/claimValidator.ts';

const SLIDE_PROPERTIES = Object.fromEntries(
  SLIDE_IDS.map((id) => [
    id,
    {
      type: Type.OBJECT,
      properties: {
        headline: { type: Type.STRING, description: 'Short headline <= 80 chars grounded in metrics.' },
        body: { type: Type.STRING, description: '1-2 concise sentences <= 240 chars citing only provided facts.' },
        supportingMetricIds: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Metric IDs from the input payload supporting this slide.',
        },
        tone: {
          type: Type.STRING,
          description: 'One of editorial, playful, reflective.',
        },
        caveat: {
          type: Type.STRING,
          description: 'Optional limitation note if coverage is partial or derived from tags.',
        },
      },
      required: ['headline', 'body', 'supportingMetricIds', 'tone'],
    },
  ]),
);

function buildMinimalNarrationContext(
  analytics: WrappedAnalytics,
  twinResult?: TwinSearchResult | null,
) {
  const m = analytics.metrics;
  return {
    username: analytics.profile.username,
    displayName: analytics.profile.displayName,
    year: analytics.year,
    timezone: analytics.coverage.requestedRange.timezone,
    coverage: {
      status: analytics.coverage.status,
      reason: analytics.coverage.reason,
      pagesFetched: analytics.coverage.pagesFetched,
      totalPagesReported: analytics.coverage.totalPagesReported,
    },
    metrics: {
      scrobbleCount: { id: m.scrobbleCount.id, value: m.scrobbleCount.value },
      uniqueArtists: { id: m.uniqueArtists.id, value: m.uniqueArtists.value },
      uniqueAlbums: { id: m.uniqueAlbums.id, value: m.uniqueAlbums.value },
      uniqueTracks: { id: m.uniqueTracks.id, value: m.uniqueTracks.value },
      activeDays: { id: m.activeDays.id, value: m.activeDays.value },
      longestStreak: { id: m.longestStreak.id, value: m.longestStreak.value },
      repeatIntensity: { id: m.repeatIntensity.id, value: m.repeatIntensity.value },
      listeningDiversity: { id: m.listeningDiversity.id, value: m.listeningDiversity.value },
      listeningPersonality: { id: m.listeningPersonality.id, value: m.listeningPersonality.value },
      topArtists: {
        id: m.topArtists.id,
        value: m.topArtists.value.slice(0, 5).map((a) => ({
          rank: a.rank,
          name: a.name,
          playcount: a.playcount,
          sharePercent: Math.round(a.share * 100),
        })),
      },
      topAlbums: {
        id: m.topAlbums.id,
        value: m.topAlbums.value.slice(0, 3).map((al) => ({
          rank: al.rank,
          name: al.name,
          artistName: al.artistName,
          playcount: al.playcount,
        })),
      },
      topTracks: {
        id: m.topTracks.id,
        value: m.topTracks.value.slice(0, 5).map((t) => ({
          rank: t.rank,
          name: t.name,
          artistName: t.artistName,
          playcount: t.playcount,
        })),
      },
      genreFingerprint: {
        id: m.genreFingerprint.id,
        value: m.genreFingerprint.value.slice(0, 5).map((g) => ({
          tag: g.tag,
          sharePercent: Math.round(g.share * 100),
        })),
      },
      monthlyScrobbles: {
        id: m.monthlyScrobbles.id,
        value: m.monthlyScrobbles.value,
      },
      hourOfDayDistribution: {
        id: m.hourOfDayDistribution.id,
        peakHours: [...m.hourOfDayDistribution.value]
          .sort((a, b) => b.count - a.count)
          .slice(0, 3),
      },
    },
    twinSummary: twinResult
      ? {
          status: twinResult.status,
          userIndex: twinResult.userIndex,
          matchedUser: twinResult.match?.userB.username,
          overallScorePercent: twinResult.match?.overallScorePercent,
          strongestSharedArtist: twinResult.match?.strongestSharedArtist?.name,
        }
      : null,
  };
}

export class GeminiStoryNarrator {
  private readonly apiKey: string;
  private readonly model: string;

  constructor(apiKey: string, model = 'gemini-3-flash-preview') {
    this.apiKey = apiKey.trim();
    this.model = model;
  }

  async narrate(
    analytics: WrappedAnalytics,
    twinResult?: TwinSearchResult | null,
  ): Promise<StoryNarration> {
    const fallback = buildDeterministicNarration(analytics, twinResult);
    if (!this.apiKey || analytics.metrics.scrobbleCount.value === 0) {
      return fallback;
    }

    try {
      const ai = new GoogleGenAI({ apiKey: this.apiKey });
      const contextPayload = buildMinimalNarrationContext(analytics, twinResult);

      const prompt = [
        'You are writing concise, editorial liner-notes copy for a Last.fm Wrapped story.',
        'STRICT RULES:',
        '1. Use ONLY numbers, entities, and facts explicitly present in the JSON payload below.',
        '2. NEVER invent emotions, life events, relationships, demographics, locations, or motivations.',
        '3. NEVER use unsupported superlatives like "biggest fan", "#1 fan", "soulmate", or "destined".',
        '4. If coverage.status is "partial", acknowledge the partial window in opening and share slides.',
        '5. Every slide must cite valid metric IDs from the payload in supportingMetricIds.',
        '6. Keep headlines under 70 characters and bodies under 220 characters.',
        '',
        'VERIFIED ANALYTICS PAYLOAD:',
        JSON.stringify(contextPayload),
      ].join('\n');

      const response = await ai.models.generateContent({
        model: this.model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseJsonSchema: {
            type: Type.OBJECT,
            properties: SLIDE_PROPERTIES,
            required: SLIDE_IDS,
          },
          temperature: 0.4,
        },
      });

      const rawText = response.text?.trim();
      if (!rawText) return fallback;

      const parsed = JSON.parse(rawText) as Partial<StoryNarration['slides']>;
      const merged = validateAndMergeNarration(parsed, analytics, fallback);

      return {
        source: 'gemini',
        model: this.model,
        generatedAt: new Date().toISOString(),
        slides: merged.sanitizedSlides,
      };
    } catch {
      return fallback;
    }
  }
}
