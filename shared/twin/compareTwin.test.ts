import { describe, expect, it } from 'vitest';
import { compareListeningTwins, type TwinInputUser } from './compareTwin.ts';

function makeUser(
  username: string,
  artists: Array<[string, number]>,
  tracks: Array<[string, string, number]>,
): TwinInputUser {
  const totalA = artists.reduce((s, [, c]) => s + c, 0) || 1;
  const totalT = tracks.reduce((s, [, , c]) => s + c, 0) || 1;
  return {
    username,
    scrobbleCount: totalA,
    topArtists: artists.map(([name, playcount], i) => ({
      key: `name:${name.toLowerCase()}`,
      name,
      playcount,
      rank: i + 1,
      share: playcount / totalA,
      sourcePeriod: '2025',
    })),
    topTracks: tracks.map(([artistName, name, playcount], i) => ({
      key: `name:${artistName.toLowerCase()}::${name.toLowerCase()}`,
      name,
      artistName,
      playcount,
      rank: i + 1,
      share: playcount / totalT,
      sourcePeriod: '2025',
    })),
  };
}

describe('compareListeningTwins', () => {
  it('is symmetric for any pair of users', () => {
    const a = makeUser(
      'alice',
      [
        ['Radiohead', 120],
        ['Portishead', 80],
        ['Bjork', 50],
        ['Massive Attack', 40],
        ['Stereolab', 30],
        ['Boards of Canada', 20],
      ],
      [
        ['Radiohead', 'Everything In Its Right Place', 45],
        ['Portishead', 'Glory Box', 30],
      ],
    );
    const b = makeUser(
      'bob',
      [
        ['Portishead', 90],
        ['Radiohead', 60],
        ['Massive Attack', 50],
        ['Bjork', 20],
        ['Stereolab', 10],
        ['Four Tet', 80],
      ],
      [
        ['Portishead', 'Glory Box', 40],
        ['Four Tet', 'Two Thousand and Seventeen', 50],
      ],
    );

    const ab = compareListeningTwins(a, b, '2025');
    const ba = compareListeningTwins(b, a, '2025');

    expect(ab.overallScorePercent).toBe(ba.overallScorePercent);
    expect(ab.components.artistJaccard).toBe(ba.components.artistJaccard);
    expect(ab.components.weightedArtistOverlap).toBe(ba.components.weightedArtistOverlap);
    expect(ab.components.rankSimilarity).toBe(ba.components.rankSimilarity);
    expect(ab.strongestSharedArtist?.name).toBe(ba.strongestSharedArtist?.name);
  });

  it('prevents same-title track collisions across different artists and renormalizes when < 5 shared artists', () => {
    const a = makeUser('alice', [['Artist One', 50]], [['Artist One', 'Home', 20]]);
    const b = makeUser('bob', [['Artist Two', 50]], [['Artist Two', 'Home', 20]]);

    const res = compareListeningTwins(a, b, '2025');
    expect(res.overallScorePercent).toBe(0);
    expect(res.sharedTracks).toHaveLength(0);
    expect(res.components.rankSimilarity).toBeNull();
    expect(res.components.weightsUsed.rank).toBe(0);
    expect(res.confidence).toBe('low');
  });

  it('returns 100% for identical profiles and grades confidence by sample size', () => {
    const fiveArtists: Array<[string, number]> = [
      ['A', 100],
      ['B', 80],
      ['C', 60],
      ['D', 40],
      ['E', 20],
    ];
    const tracks: Array<[string, string, number]> = [['A', 'Song 1', 50]];
    const sparse1 = makeUser('u1', fiveArtists, tracks);
    const sparse2 = makeUser('u2', fiveArtists, tracks);

    const sparseRes = compareListeningTwins(sparse1, sparse2, '2025');
    expect(sparseRes.overallScorePercent).toBe(100);
    expect(sparseRes.confidence).toBe('low');

    const richArtists: Array<[string, number]> = Array.from({ length: 20 }, (_, i) => [
      `Artist ${i + 1}`,
      30,
    ]);
    const rich1 = makeUser('r1', richArtists, tracks);
    const rich2 = makeUser('r2', richArtists, tracks);
    const richRes = compareListeningTwins(rich1, rich2, '2025');
    expect(richRes.overallScorePercent).toBe(100);
    expect(richRes.confidence).toBe('medium');
  });
});
