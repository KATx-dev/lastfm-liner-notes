import 'dotenv/config';
import path from 'node:path';

export interface ServerConfig {
  port: number;
  lastfmApiKey: string;
  lastfmUserAgent: string;
  geminiApiKey: string;
  geminiModel: string;
  dbPath: string;
  defaultMaxPages: number;
  earlyTesterThreshold: number;
}

export function loadConfig(): ServerConfig {
  const port = Number(process.env.PORT ?? 8787);
  const defaultMaxPages = Math.max(1, Math.min(500, Number(process.env.DEFAULT_MAX_PAGES ?? 250)));
  const earlyTesterThreshold = Math.max(1, Number(process.env.EARLY_TESTER_THRESHOLD ?? 30));

  return {
    port: Number.isFinite(port) ? port : 8787,
    lastfmApiKey: (process.env.LASTFM_API_KEY ?? '').trim(),
    lastfmUserAgent:
      (process.env.LASTFM_USER_AGENT ?? 'LastfmWrappedLinerNotes/1.0 (+https://last.fm/api)').trim(),
    geminiApiKey: (process.env.GEMINI_API_KEY ?? '').trim(),
    geminiModel: (process.env.GEMINI_MODEL ?? 'gemini-3-flash-preview').trim(),
    dbPath: path.resolve(process.cwd(), process.env.WRAPPED_DB_PATH ?? './data/wrapped.sqlite'),
    defaultMaxPages,
    earlyTesterThreshold,
  };
}
