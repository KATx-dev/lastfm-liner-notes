import { describe, expect, it, vi } from 'vitest';
import { HttpLastfmClient } from './client.ts';
import { LastfmProviderError } from './types.ts';

describe('HttpLastfmClient', () => {
  it('paginates recent tracks and marks partial when page cap is reached', async () => {
    const fetchMock = vi.fn(async (input: string | URL) => {
      const url = new URL(String(input));
      const page = Number(url.searchParams.get('page') ?? '1');
      return new Response(
        JSON.stringify({
          recenttracks: {
            '@attr': { page: String(page), totalPages: '3', total: '6' },
            track: [
              {
                name: `Track ${page}`,
                artist: { name: 'Artist A' },
                album: { '#text': 'Album A' },
                date: { uts: String(1704067200 + page * 100) },
                image: [
                  {
                    size: 'extralarge',
                    '#text': 'https://lastfm.freetls.fastly.net/i/u/300x300/2a96cbd8b46e442fc41c2b86b821562f.png',
                  },
                ],
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const client = new HttpLastfmClient({
      apiKey: 'test-key',
      userAgent: 'TestAgent/1.0',
      fetchImpl: fetchMock as unknown as typeof fetch,
      minIntervalMs: 0,
    });

    const { result } = await client.getRecentTracksWindow({
      username: 'alice',
      fromUnix: 1704067200,
      toUnix: 1735689600,
      timezone: 'UTC',
      maxPages: 2,
    });

    expect(result.coverage.pagesFetched).toBe(2);
    expect(result.coverage.totalPagesReported).toBe(3);
    expect(result.coverage.status).toBe('partial');
    expect(result.coverage.cappedByPageLimit).toBe(true);
    expect(result.scrobbles).toHaveLength(2);
    expect(result.scrobbles[0].imageUrl).toBeUndefined();
  });

  it('maps Last.fm error 17 to PRIVATE_PROFILE without retrying', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ error: 17, message: 'Login: User required to be logged in' }), {
        status: 200,
      }),
    );

    const client = new HttpLastfmClient({
      apiKey: 'test-key',
      userAgent: 'TestAgent/1.0',
      fetchImpl: fetchMock as unknown as typeof fetch,
      minIntervalMs: 0,
    });

    await expect(client.getUserInfo('private_user')).rejects.toMatchObject({
      code: 'PRIVATE_PROFILE',
      retryable: false,
    } satisfies Partial<LastfmProviderError>);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
