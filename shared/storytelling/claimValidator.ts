import type { WrappedAnalytics } from '../types/metrics.ts';
import type { SlideId, SlideNarrative, StoryNarration } from '../types/story.ts';

const BANNED_SUPERLATIVES = [
  'biggest fan',
  '#1 fan',
  'number one fan',
  'soulmate',
  'destined',
  'meant to be',
  'going through a breakup',
  'heartbreak',
  'depressed',
  'mental health',
];

export const SLIDE_IDS: SlideId[] = [
  'opening',
  'scale',
  'topArtist',
  'topTracks',
  'genres',
  'timeline',
  'personality',
  'twin',
  'share',
];

export interface ValidationResult {
  valid: boolean;
  reasons: string[];
  sanitizedSlides: Record<SlideId, SlideNarrative>;
}

/**
 * Validates AI-generated slide narratives against the verified WrappedAnalytics payload.
 * Any slide that fails metric-ID grounding or uses prohibited psychological/superlative claims
 * falls back individually to its deterministic template so one bad slide never breaks the story.
 */
export function validateAndMergeNarration(
  candidate: Partial<Record<SlideId, SlideNarrative>>,
  analytics: WrappedAnalytics,
  fallback: StoryNarration,
): ValidationResult {
  const validMetricIds = new Set(Object.keys(analytics.metrics));
  const reasons: string[] = [];
  const sanitized = { ...fallback.slides };

  for (const slideId of SLIDE_IDS) {
    const slide = candidate[slideId];
    if (!slide) {
      reasons.push(`Missing slide "${slideId}"`);
      continue;
    }

    const headline = typeof slide.headline === 'string' ? slide.headline.trim() : '';
    const body = typeof slide.body === 'string' ? slide.body.trim() : '';
    const ids = Array.isArray(slide.supportingMetricIds)
      ? slide.supportingMetricIds.filter((id) => validMetricIds.has(id))
      : [];

    if (!headline || headline.length > 90) {
      reasons.push(`Slide "${slideId}" headline empty or exceeds 90 chars`);
      continue;
    }
    if (!body || body.length > 260) {
      reasons.push(`Slide "${slideId}" body empty or exceeds 260 chars`);
      continue;
    }
    if (ids.length === 0) {
      reasons.push(`Slide "${slideId}" lacks valid supportingMetricIds`);
      continue;
    }

    const combinedLower = `${headline} ${body}`.toLowerCase();
    const bannedHit = BANNED_SUPERLATIVES.find((term) => combinedLower.includes(term));
    if (bannedHit) {
      reasons.push(`Slide "${slideId}" contained disallowed claim "${bannedHit}"`);
      continue;
    }

    sanitized[slideId] = {
      headline,
      body,
      supportingMetricIds: ids,
      tone: slide.tone === 'playful' || slide.tone === 'reflective' ? slide.tone : 'editorial',
      caveat:
        analytics.coverage.status === 'partial'
          ? slide.caveat?.trim() || analytics.coverage.reason
          : slide.caveat?.trim() || undefined,
    };
  }

  return {
    valid: reasons.length === 0,
    reasons,
    sanitizedSlides: sanitized,
  };
}
