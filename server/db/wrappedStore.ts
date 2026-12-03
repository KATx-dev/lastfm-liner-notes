import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import type { ArtistStat, CoverageStatus, TrackStat } from '../../shared/types/domain.ts';
import type { TwinComparison, TwinSearchResult } from '../../shared/types/twin.ts';
import {
  compareListeningTwins,
  isQualifiedTwinMatch,
  type TwinInputUser,
} from '../../shared/twin/compareTwin.ts';

export interface PersistedWrappedProfile {
  personalToken: string;
  userIndex: number;
  username: string;
  displayName?: string;
  avatarUrl?: string;
  year: number;
  timezone: string;
  scrobbleCount: number;
  coverageStatus: CoverageStatus;
  archetype: string;
  topArtists: ArtistStat[];
  topTracks: TrackStat[];
  createdAt: string;
  updatedAt: string;
}

export interface UpsertProfileInput {
  username: string;
  displayName?: string;
  avatarUrl?: string;
  year: number;
  timezone: string;
  scrobbleCount: number;
  coverageStatus: CoverageStatus;
  archetype: string;
  topArtists: ArtistStat[];
  topTracks: TrackStat[];
}

export class WrappedTwinStore {
  private readonly dbPath: string;
  private readonly earlyTesterThreshold: number;
  private sql: SqlJsStatic | null = null;
  private db: Database | null = null;
  private initPromise: Promise<void> | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(dbPath: string, earlyTesterThreshold = 30) {
    this.dbPath = dbPath;
    this.earlyTesterThreshold = earlyTesterThreshold;
  }

  async init(): Promise<void> {
    if (this.db) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const require = createRequire(import.meta.url);
      const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm');
      this.sql = await initSqlJs({
        locateFile: () => wasmPath,
      });

      let fileBytes: Uint8Array | undefined;
      try {
        const buf = await fs.readFile(this.dbPath);
        fileBytes = new Uint8Array(buf);
      } catch {
        fileBytes = undefined;
      }

      this.db = new this.sql.Database(fileBytes);
      this.db.run(`
        CREATE TABLE IF NOT EXISTS wrapped_profiles (
          user_index INTEGER PRIMARY KEY AUTOINCREMENT,
          personal_token TEXT NOT NULL UNIQUE,
          username TEXT NOT NULL,
          display_name TEXT,
          avatar_url TEXT,
          year INTEGER NOT NULL,
          timezone TEXT NOT NULL,
          scrobble_count INTEGER NOT NULL,
          coverage_status TEXT NOT NULL,
          archetype TEXT NOT NULL,
          top_artists_json TEXT NOT NULL,
          top_tracks_json TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        CREATE UNIQUE INDEX IF NOT EXISTS idx_wrapped_user_year ON wrapped_profiles(username, year);
        CREATE INDEX IF NOT EXISTS idx_wrapped_token ON wrapped_profiles(personal_token);
      `);

      await this.persistToDisk();
    })();

    return this.initPromise;
  }

  private async persistToDisk(): Promise<void> {
    if (!this.db) return;
    const data = this.db.export();
    const dir = path.dirname(this.dbPath);
    const tmpPath = `${this.dbPath}.${process.pid}.${Date.now()}.tmp`;

    this.writeQueue = this.writeQueue.then(async () => {
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(tmpPath, Buffer.from(data));
      await fs.rename(tmpPath, this.dbPath);
    });
    await this.writeQueue;
  }

  private rowToProfile(row: Record<string, unknown>): PersistedWrappedProfile {
    return {
      userIndex: Number(row.user_index),
      personalToken: String(row.personal_token),
      username: String(row.username),
      displayName: row.display_name ? String(row.display_name) : undefined,
      avatarUrl: row.avatar_url ? String(row.avatar_url) : undefined,
      year: Number(row.year),
      timezone: String(row.timezone),
      scrobbleCount: Number(row.scrobble_count),
      coverageStatus: String(row.coverage_status) as CoverageStatus,
      archetype: String(row.archetype),
      topArtists: JSON.parse(String(row.top_artists_json)) as ArtistStat[],
      topTracks: JSON.parse(String(row.top_tracks_json)) as TrackStat[],
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  private selectOne(sqlText: string, params: Array<string | number | null>): PersistedWrappedProfile | null {
    if (!this.db) throw new Error('WrappedTwinStore not initialized');
    const stmt = this.db.prepare(sqlText);
    try {
      stmt.bind(params);
      if (!stmt.step()) return null;
      return this.rowToProfile(stmt.getAsObject());
    } finally {
      stmt.free();
    }
  }

  private selectMany(sqlText: string, params: Array<string | number | null>): PersistedWrappedProfile[] {
    if (!this.db) throw new Error('WrappedTwinStore not initialized');
    const stmt = this.db.prepare(sqlText);
    const results: PersistedWrappedProfile[] = [];
    try {
      stmt.bind(params);
      while (stmt.step()) {
        results.push(this.rowToProfile(stmt.getAsObject()));
      }
      return results;
    } finally {
      stmt.free();
    }
  }

  async upsertProfile(input: UpsertProfileInput): Promise<PersistedWrappedProfile> {
    await this.init();
    if (!this.db) throw new Error('Database unavailable');

    const normUser = input.username.trim().toLowerCase();
    const now = new Date().toISOString();
    const compactArtists = input.topArtists.slice(0, 100);
    const compactTracks = input.topTracks.slice(0, 100);

    const existing = this.selectOne(
      'SELECT * FROM wrapped_profiles WHERE username = ? AND year = ?',
      [normUser, input.year],
    );

    if (existing) {
      this.db.run(
        `UPDATE wrapped_profiles
         SET display_name = ?, avatar_url = ?, timezone = ?, scrobble_count = ?,
             coverage_status = ?, archetype = ?, top_artists_json = ?, top_tracks_json = ?, updated_at = ?
         WHERE user_index = ?`,
        [
          input.displayName ?? null,
          input.avatarUrl ?? null,
          input.timezone,
          input.scrobbleCount,
          input.coverageStatus,
          input.archetype,
          JSON.stringify(compactArtists),
          JSON.stringify(compactTracks),
          now,
          existing.userIndex,
        ],
      );
    } else {
      const token = crypto.randomBytes(8).toString('base64url');
      this.db.run(
        `INSERT INTO wrapped_profiles (
          personal_token, username, display_name, avatar_url, year, timezone,
          scrobble_count, coverage_status, archetype, top_artists_json, top_tracks_json,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          token,
          normUser,
          input.displayName ?? null,
          input.avatarUrl ?? null,
          input.year,
          input.timezone,
          input.scrobbleCount,
          input.coverageStatus,
          input.archetype,
          JSON.stringify(compactArtists),
          JSON.stringify(compactTracks),
          now,
          now,
        ],
      );
    }

    await this.persistToDisk();
    const saved = this.selectOne(
      'SELECT * FROM wrapped_profiles WHERE username = ? AND year = ?',
      [normUser, input.year],
    );
    if (!saved) throw new Error('Failed to retrieve saved Wrapped profile');
    return saved;
  }

  async getByToken(token: string): Promise<PersistedWrappedProfile | null> {
    await this.init();
    return this.selectOne('SELECT * FROM wrapped_profiles WHERE personal_token = ?', [token.trim()]);
  }

  async getByUsernameAndYear(username: string, year: number): Promise<PersistedWrappedProfile | null> {
    await this.init();
    return this.selectOne('SELECT * FROM wrapped_profiles WHERE username = ? AND year = ?', [
      username.trim().toLowerCase(),
      year,
    ]);
  }

  async getPoolCount(): Promise<number> {
    await this.init();
    if (!this.db) return 0;
    const stmt = this.db.prepare('SELECT COUNT(*) AS cnt FROM wrapped_profiles');
    try {
      stmt.step();
      const row = stmt.getAsObject();
      return Number(row.cnt ?? 0);
    } finally {
      stmt.free();
    }
  }

  private toTwinInput(p: PersistedWrappedProfile): TwinInputUser {
    return {
      username: p.username,
      displayName: p.displayName,
      avatarUrl: p.avatarUrl,
      scrobbleCount: p.scrobbleCount,
      topArtists: p.topArtists,
      topTracks: p.topTracks,
    };
  }

  async findTwinForProfile(target: PersistedWrappedProfile): Promise<TwinSearchResult> {
    await this.init();
    const poolSize = await this.getPoolCount();
    const personalPath = `/?twin=${encodeURIComponent(target.personalToken)}`;

    // Prefer same-year peers first, then fall back to other years if needed (explicitly labelled)
    const sameYearPeers = this.selectMany(
      'SELECT * FROM wrapped_profiles WHERE username != ? AND year = ? AND scrobble_count > 0',
      [target.username, target.year],
    );
    const otherYearPeers =
      sameYearPeers.length > 0
        ? []
        : this.selectMany(
            'SELECT * FROM wrapped_profiles WHERE username != ? AND year != ? AND scrobble_count > 0',
            [target.username, target.year],
          );

    const candidates = sameYearPeers.length > 0 ? sameYearPeers : otherYearPeers;

    let bestComparison: TwinComparison | null = null;
    for (const peer of candidates) {
      const periodLabel =
        peer.year === target.year
          ? `${target.year} Wrapped pool`
          : `${target.year} vs ${peer.year} Wrapped pool`;

      const comparison = compareListeningTwins(
        this.toTwinInput(target),
        this.toTwinInput(peer),
        periodLabel,
      );

      if (!isQualifiedTwinMatch(comparison)) continue;

      if (
        !bestComparison ||
        comparison.overallScorePercent > bestComparison.overallScorePercent ||
        (comparison.overallScorePercent === bestComparison.overallScorePercent &&
          comparison.sharedArtists.length > bestComparison.sharedArtists.length)
      ) {
        bestComparison = comparison;
      }
    }

    if (bestComparison) {
      return {
        status: 'matched',
        userIndex: target.userIndex,
        earlyTesterThreshold: this.earlyTesterThreshold,
        personalToken: target.personalToken,
        personalPath,
        poolSize,
        match: bestComparison,
        message: `Matched with ${bestComparison.userB.displayName || bestComparison.userB.username} (${bestComparison.overallScorePercent}% overlap in this sample) from ${poolSize} saved Wrapped profiles.`,
      };
    }

    if (target.userIndex <= this.earlyTesterThreshold) {
      return {
        status: 'pending_early_tester',
        userIndex: target.userIndex,
        earlyTesterThreshold: this.earlyTesterThreshold,
        personalToken: target.personalToken,
        personalPath,
        poolSize,
        message: `You're listener #${target.userIndex} among our first ${this.earlyTesterThreshold} testers — we're still counting Wrappeds. Save your personal link and check back later to reveal your Listening Twin.`,
      };
    }

    return {
      status: 'unique_so_far',
      userIndex: target.userIndex,
      earlyTesterThreshold: this.earlyTesterThreshold,
      personalToken: target.personalToken,
      personalPath,
      poolSize,
      message: `You're listener #${target.userIndex} and your taste is unique in our ${poolSize}-profile database so far — we're still finding your Listening Twin. Keep your personal link to check back anytime.`,
    };
  }
}
