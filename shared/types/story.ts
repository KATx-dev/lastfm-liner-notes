export type SlideId =
  | 'opening'
  | 'scale'
  | 'topArtist'
  | 'topTracks'
  | 'genres'
  | 'timeline'
  | 'personality'
  | 'twin'
  | 'share';

export interface SlideNarrative {
  headline: string;
  body: string;
  supportingMetricIds: string[];
  tone: 'editorial' | 'playful' | 'reflective';
  caveat?: string;
}

export interface StoryNarration {
  source: 'gemini' | 'deterministic-fallback';
  model?: string;
  generatedAt: string;
  slides: Record<SlideId, SlideNarrative>;
}
