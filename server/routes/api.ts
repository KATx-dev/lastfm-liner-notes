import { Hono } from 'hono';
import { z } from 'zod';
import { isValidTimezone } from '../../shared/analytics/timezone.ts';
import { LastfmProviderError } from '../providers/lastfm/types.ts';
import type { WrappedService } from '../services/wrappedService.ts';

const LASTFM_USERNAME_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9_-]{1,14}$/;
const LB_USERNAME_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._ -]{0,63}$/;

function isValidSourceUsername(username: string, source: 'listenbrainz' | 'lastfm'): boolean {
  return source === 'lastfm'
    ? LASTFM_USERNAME_REGEX.test(username)
    : LB_USERNAME_REGEX.test(username);
}

const wrappedQuerySchema = z.object({
  source: z.enum(['listenbrainz', 'lastfm']).default('listenbrainz'),
  year: z.coerce
    .number()
    .int()
    .min(2002)
    .max(2030)
    .default(new Date().getFullYear()),
  timezone: z
    .string()
    .default('UTC')
    .transform((tz) => (isValidTimezone(tz) ? tz : 'UTC')),
  maxPages: z.coerce.number().int().min(1).max(500).optional(),
  refresh: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1'),
  ai: z
    .string()
    .optional()
    .transform((v) => v !== 'false' && v !== '0'),
});

const twinCompareSchema = z.object({
  source: z.enum(['listenbrainz', 'lastfm']).default('listenbrainz'),
  userA: z.string().trim().min(1).max(64),
  userB: z.string().trim().min(1).max(64),
  year: z.coerce.number().int().min(2002).max(2030).default(new Date().getFullYear()),
});

export function createApiRouter(service: WrappedService, geminiEnabled: boolean, lastfmConfigured: boolean) {
  const api = new Hono();

  api.get('/health', (c) =>
    c.json({
      ok: true,
      defaultSource: lastfmConfigured ? 'lastfm' : 'listenbrainz',
      lastfmConfigured,
      listenbrainzConfigured: true,
      geminiEnabled,
    }),
  );

  api.get('/wrapped/:username', async (c) => {
    const username = c.req.param('username')?.trim() ?? '';
    const parsed = wrappedQuerySchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json(
        {
          code: 'INVALID_USERNAME',
          message: parsed.error.issues[0]?.message ?? 'Invalid query parameters.',
          retryable: false,
        },
        400,
      );
    }

    if (!isValidSourceUsername(username, parsed.data.source)) {
      return c.json(
        {
          code: 'INVALID_USERNAME',
          message:
            parsed.data.source === 'lastfm'
              ? 'Last.fm usernames must be 2–15 characters (letters, numbers, hyphens, or underscores).'
              : 'Enter a valid ListenBrainz username (1–64 characters).',
          retryable: false,
        },
        400,
      );
    }

    try {
      const bundle = await service.generateWrapped({
        username,
        source: parsed.data.source,
        year: parsed.data.year,
        timezone: parsed.data.timezone,
        maxPages: parsed.data.maxPages,
        refresh: parsed.data.refresh,
        useAi: parsed.data.ai,
      });
      return c.json(bundle);
    } catch (err) {
      if (err instanceof LastfmProviderError) {
        return c.json(
          {
            code: err.code,
            message: err.message,
            retryable: err.retryable,
          },
          err.httpStatus as 400 | 403 | 404 | 429 | 500 | 502 | 503 | 504,
        );
      }
      return c.json(
        {
          code: 'UNKNOWN_ERROR',
          message: 'Unexpected server error while compiling your Wrapped.',
          retryable: true,
        },
        500,
      );
    }
  });

  api.get('/twin/check/:token', async (c) => {
    const token = c.req.param('token')?.trim() ?? '';
    if (!/^[a-zA-Z0-9_-]{6,32}$/.test(token)) {
      return c.json({ code: 'INVALID_USERNAME', message: 'Invalid personal link token.', retryable: false }, 400);
    }

    const result = await service.checkTwinByToken(token);
    if (!result) {
      return c.json(
        {
          code: 'USER_NOT_FOUND',
          message: 'No saved Wrapped profile matches that personal link yet.',
          retryable: false,
        },
        404,
      );
    }

    return c.json(result);
  });

  api.get('/twin/compare', async (c) => {
    const parsed = twinCompareSchema.safeParse(c.req.query());
    if (!parsed.success) {
      return c.json(
        {
          code: 'INVALID_USERNAME',
          message: parsed.error.issues[0]?.message ?? 'Enter two valid Last.fm usernames.',
          retryable: false,
        },
        400,
      );
    }

    if (!isValidSourceUsername(parsed.data.userA, parsed.data.source) ||
        !isValidSourceUsername(parsed.data.userB, parsed.data.source)) {
      return c.json(
        {
          code: 'INVALID_USERNAME',
          message: 'Enter two valid usernames to compare.',
          retryable: false,
        },
        400,
      );
    }

    try {
      const comparison = await service.compareExplicitUsers(parsed.data);
      return c.json(comparison);
    } catch (err) {
      if (err instanceof LastfmProviderError) {
        return c.json(
          {
            code: err.code,
            message: err.message,
            retryable: err.retryable,
          },
          err.httpStatus as 400 | 403 | 404 | 429 | 500 | 502 | 503 | 504,
        );
      }
      return c.json(
        {
          code: 'UNKNOWN_ERROR',
          message: 'Unable to compare those Last.fm profiles right now.',
          retryable: true,
        },
        500,
      );
    }
  });

  return api;
}
