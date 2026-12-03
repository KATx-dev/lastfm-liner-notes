import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { WrappedTwinStore } from './wrappedStore.ts';
import type { ArtistStat, TrackStat } from '../../shared/types/domain.ts';

const tmpDirs: string[] = [];

async function makeTempDbPath(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'wrapped-db-test-'));
  tmpDirs.push(dir);
  return path.join(dir, 'wrapped.sqlite');
}

afterEach(async () => {
  await Promise.all(tmpDirs.splice(0).map((d) => fs.rm(d, { recursive: true, force: true })));
});

const artistsSample = (names: string[]): ArtistStat[] =>
  names.map((name, i) => ({
    key: `name:${name.toLowerCase()}`,
    name,
    playcount: 100 - i * 10,
    rank: i + 1,
    share: 1 / names.length,
    sourcePeriod: '2025',
  }));

const tracksSample = (pairs: Array<[string, string]>): TrackStat[] =>
  pairs.map(([artistName, name], i) => ({
    key: `name:${artistName.toLowerCase()}::${name.toLowerCase()}`,
    name,
    artistName,
    playcount: 40 - i * 5,
    rank: i + 1,
    share: 1 / pairs.length,
    sourcePeriod: '2025',
  }));

describe('WrappedTwinStore', () => {
  it('handles top-30 pending state, >30 unique state, and dynamic twin discovery on recheck', async () => {
    const dbPath = await makeTempDbPath();
    const store = new WrappedTwinStore(dbPath, 30);

    // First tester (#1) with no peers yet
    const user1 = await store.upsertProfile({
      username: 'earlybird',
      year: 2025,
      timezone: 'UTC',
      scrobbleCount: 500,
      coverageStatus: 'complete',
      archetype: 'Wide-Spectrum Explorer',
      topArtists: artistsSample(['Broadcast', 'Stereolab', 'Portishead']),
      topTracks: tracksSample([['Broadcast', 'Pendulum']]),
    });

    expect(user1.userIndex).toBe(1);
    const firstCheck = await store.findTwinForProfile(user1);
    expect(firstCheck.status).toBe('pending_early_tester');
    expect(firstCheck.personalToken).toBe(user1.personalToken);

    // Add 30 unrelated listeners so user #31 exceeds the early tester threshold
    for (let i = 2; i <= 31; i += 1) {
      await store.upsertProfile({
        username: `listener_${i}`,
        year: 2025,
        timezone: 'UTC',
        scrobbleCount: 300,
        coverageStatus: 'complete',
        archetype: 'Balanced Listener',
        topArtists: artistsSample([`UniqueArtistA_${i}`, `UniqueArtistB_${i}`]),
        topTracks: tracksSample([[`UniqueArtistA_${i}`, `Track_${i}`]]),
      });
    }

    const user31 = await store.getByUsernameAndYear('listener_31', 2025);
    expect(user31?.userIndex).toBe(31);
    const check31 = await store.findTwinForProfile(user31!);
    expect(check31.status).toBe('unique_so_far');

    // Now add a matching twin for user #1 and verify user #1's personal link resolves to matched
    await store.upsertProfile({
      username: 'twin_match',
      year: 2025,
      timezone: 'UTC',
      scrobbleCount: 450,
      coverageStatus: 'complete',
      archetype: 'Wide-Spectrum Explorer',
      topArtists: artistsSample(['Broadcast', 'Stereolab', 'Portishead']),
      topTracks: tracksSample([['Broadcast', 'Pendulum']]),
    });

    const reloadedStore = new WrappedTwinStore(dbPath, 30);
    const savedEarly = await reloadedStore.getByToken(user1.personalToken);
    expect(savedEarly).not.toBeNull();
    const updatedCheck = await reloadedStore.findTwinForProfile(savedEarly!);
    expect(updatedCheck.status).toBe('matched');
    expect(updatedCheck.match?.userB.username).toBe('twin_match');
  });
});
