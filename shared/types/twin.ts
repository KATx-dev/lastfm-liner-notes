export interface TwinProfileSide {
  username: string;
  displayName?: string;
  avatarUrl?: string;
  sampleArtistCount: number;
  sampleTrackCount: number;
  sampleScrobbleCount: number;
}

export interface TwinComponentBreakdown {
  artistJaccard: number;
  weightedArtistOverlap: number;
  trackJaccard: number;
  weightedTrackOverlap: number;
  rankSimilarity: number | null;
  weightsUsed: {
    artist: number;
    track: number;
    rank: number;
  };
  omittedComponents: string[];
}

export interface TwinComparison {
  formulaVersion: 'twin-v1.0';
  periodLabel: string;
  overallScorePercent: number;
  confidence: 'low' | 'medium' | 'high';
  confidenceReason: string;
  userA: TwinProfileSide;
  userB: TwinProfileSide;
  components: TwinComponentBreakdown;
  strongestSharedArtist: {
    name: string;
    userAShare: number;
    userBShare: number;
  } | null;
  sharedArtists: Array<{
    name: string;
    userACount: number;
    userBCount: number;
  }>;
  sharedTracks: Array<{
    name: string;
    artistName: string;
    userACount: number;
    userBCount: number;
  }>;
  distinctiveForA: Array<{
    name: string;
    count: number;
    share: number;
  }>;
  distinctiveForB: Array<{
    name: string;
    count: number;
    share: number;
  }>;
  explanation: string;
}

export type TwinMatchStatus = 'matched' | 'pending_early_tester' | 'unique_so_far';

export interface TwinSearchResult {
  status: TwinMatchStatus;
  userIndex: number;
  earlyTesterThreshold: number;
  personalToken: string;
  personalPath: string;
  poolSize: number;
  match?: TwinComparison;
  message: string;
}
