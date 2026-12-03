import type { ApiErrorPayload } from '@shared/types/domain';
import type { StoryNarration } from '@shared/types/story';
import type { TwinComparison, TwinSearchResult } from '@shared/types/twin';
import type { WrappedAnalytics } from '@shared/types/metrics';

export type DataSource = 'listenbrainz' | 'lastfm';

export interface HealthResponse {
  ok: boolean;
  defaultSource: DataSource;
  lastfmConfigured: boolean;
  listenbrainzConfigured: boolean;
  geminiEnabled: boolean;
}

export interface WrappedBundleResponse {
  analytics: WrappedAnalytics;
  narration: StoryNarration;
  twin: TwinSearchResult;
}

export interface TwinCheckResponse {
  profile: {
    username: string;
    displayName?: string;
    avatarUrl?: string;
    year: number;
    timezone: string;
    scrobbleCount: number;
    archetype: string;
    topArtists: Array<{ name: string; playcount: number }>;
  };
  twin: TwinSearchResult;
}

export class ClientApiError extends Error {
  readonly payload: ApiErrorPayload;

  constructor(payload: ApiErrorPayload) {
    super(payload.message);
    this.payload = payload;
  }
}

async function parseOrThrow<T>(res: Response): Promise<T> {
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new ClientApiError({
      code: 'MALFORMED_RESPONSE',
      message: `Unexpected server response (${res.status}).`,
      retryable: true,
    });
  }

  if (!res.ok) {
    const err = body as Partial<ApiErrorPayload>;
    throw new ClientApiError({
      code: err.code ?? 'UNKNOWN_ERROR',
      message: err.message ?? `Request failed (${res.status}).`,
      retryable: Boolean(err.retryable),
    });
  }

  return body as T;
}

export async function fetchHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const res = await fetch('/api/health', { signal });
  return parseOrThrow<HealthResponse>(res);
}

export async function fetchWrappedBundle(params: {
  username: string;
  source: DataSource;
  year: number;
  timezone: string;
  maxPages?: number;
  refresh?: boolean;
  ai?: boolean;
  signal?: AbortSignal;
}): Promise<WrappedBundleResponse> {
  const qs = new URLSearchParams({
    source: params.source,
    year: String(params.year),
    timezone: params.timezone,
    ai: params.ai === false ? 'false' : 'true',
  });
  if (params.maxPages) qs.set('maxPages', String(params.maxPages));
  if (params.refresh) qs.set('refresh', 'true');

  const res = await fetch(`/api/wrapped/${encodeURIComponent(params.username.trim())}?${qs.toString()}`, {
    signal: params.signal,
  });
  return parseOrThrow<WrappedBundleResponse>(res);
}

export async function fetchTwinCheckByToken(
  token: string,
  signal?: AbortSignal,
): Promise<TwinCheckResponse> {
  const res = await fetch(`/api/twin/check/${encodeURIComponent(token.trim())}`, { signal });
  return parseOrThrow<TwinCheckResponse>(res);
}

export async function compareTwinUsers(params: {
  userA: string;
  userB: string;
  source: DataSource;
  year: number;
  signal?: AbortSignal;
}): Promise<TwinComparison> {
  const qs = new URLSearchParams({
    userA: params.userA.trim(),
    userB: params.userB.trim(),
    source: params.source,
    year: String(params.year),
  });
  const res = await fetch(`/api/twin/compare?${qs.toString()}`, { signal: params.signal });
  return parseOrThrow<TwinComparison>(res);
}
