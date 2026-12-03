import { Hono } from 'hono';
import { loadConfig } from './config/env.ts';
import { WrappedTwinStore } from './db/wrappedStore.ts';
import { HttpLastfmClient } from './providers/lastfm/client.ts';
import { ListenBrainzClient } from './providers/listenbrainz/client.ts';
import { createApiRouter } from './routes/api.ts';
import { GeminiStoryNarrator } from './services/geminiNarrator.ts';
import { WrappedService } from './services/wrappedService.ts';

export function createApiApp() {
  const config = loadConfig();
  const store = new WrappedTwinStore(config.dbPath, config.earlyTesterThreshold);

  const listenbrainz = new ListenBrainzClient({
    userAgent: config.lastfmUserAgent,
  });

  const lastfm = config.lastfmApiKey
    ? new HttpLastfmClient({
        apiKey: config.lastfmApiKey,
        userAgent: config.lastfmUserAgent,
      })
    : undefined;

  const narrator = new GeminiStoryNarrator(config.geminiApiKey, config.geminiModel);

  const service = new WrappedService({
    providers: { listenbrainz, lastfm },
    store,
    narrator,
    defaultMaxPages: config.defaultMaxPages,
  });

  const app = new Hono();
  app.route(
    '/api',
    createApiRouter(service, Boolean(config.geminiApiKey), Boolean(config.lastfmApiKey)),
  );

  return { app, config, store };
}
