import { describe, expect, it, vi } from 'vitest';
import { ListenBrainzClient } from './client.ts';
import { LastfmProviderError } from '../lastfm/types.ts';

describe('ListenBrainzClient', () => {
  it('paginates with exclusive max_ts/min_ts and extracts Cover Art Archive images', async () => {
    const fetchMock = vi.fn(async (input: string | URL) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/listen-count')) {
        return new Response(JSON.stringify({ payload: { count: 2 } }), { status: 200 });
      }

      return new Response(
        JSON.stringify({
          payload: {
            listens: [
              {
                listened_at: 1704067400,
                track_metadata: {
                  artist_name: 'Broadcast',
                  track_name: 'Pendulum',
                  release_name: 'Haha Sound',
                  mbid_mapping: {
                    artist_mbids: ['11111111-1111-1111-1111-111111111111'],
                    caa_id: 12345,
                    caa_release_mbid: '22222222-2222-2222-2222-222222222222',
                  },
                },
              },
            ],
          },
        }),
        { status: 200 },
      );
    });

    const client = new ListenBrainzClient({
      userAgent: 'TestWrapped/1.0',
      fetchImpl: fetchMock as unknown as typeof fetch,
      minIntervalMs: 0,
    });

    const info = await client.getUserInfo('alice');
    expect(info.profile.playcount).toBe(2);

    const { result } = await client.getRecentTracksWindow({
      username: 'alice',
      fromUnix: 1704067200,
      toUnix: 1735689600,
      timezone: 'UTC',
      maxPages: 10,
    });

    expect(result.coverage.status).toBe('complete');
    expect(result.scrobbles).toHaveLength(1);
    expect(result.scrobbles[0].imageUrl).toBe(
      'https://coverartarchive.org/release/22222222-2222-2222-2222-222222222222/12345-250.jpg',
    );
    const listensCallUrl = String(fetchMock.mock.calls[1][0]);
    expect(listensCallUrl).toContain('min_ts=1704067199');
    expect(listensCallUrl).toContain('max_ts=1735689600');
  });

  it('maps 404 to USER_NOT_FOUND without retrying', async () => {
    const fetchMock = vi.fn(async () => new Response('Not found', { status: 404 }));
    const client = new ListenBrainzClient({
      userAgent: 'TestWrapped/1.0',
      fetchImpl: fetchMock as unknown as typeof fetch,
      minIntervalMs: 0,
    });

    await expect(client.getUserInfo('nobody_here')).rejects.toMatchObject({
      code: 'USER_NOT_FOUND',
      retryable: false,
    } satisfies Partial<LastfmProviderError>);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
