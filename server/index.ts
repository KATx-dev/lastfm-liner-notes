import fs from 'node:fs/promises';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { loadConfig } from './config/env.ts';
import { WrappedTwinStore } from './db/wrappedStore.ts';
import { HttpLastfmClient } from './providers/lastfm/client.ts';
import { ListenBrainzClient } from './providers/listenbrainz/client.ts';
import { createApiRouter } from './routes/api.ts';
import { GeminiStoryNarrator } from './services/geminiNarrator.ts';
import { WrappedService } from './services/wrappedService.ts';

async function bootstrap() {
  const config = loadConfig();

  const store = new WrappedTwinStore(config.dbPath, config.earlyTesterThreshold);
  await store.init();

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

  const distDir = path.resolve(process.cwd(), 'dist');
  const distExists = await fs
    .stat(distDir)
    .then((s) => s.isDirectory())
    .catch(() => false);

  if (distExists) {
    app.use('/*', serveStatic({ root: './dist' }));
    app.get('*', serveStatic({ path: './dist/index.html' }));
  }

  const server = serve(
    {
      fetch: app.fetch,
      port: config.port,
    },
    (info) => {
      console.log(`Last.fm Liner Notes server listening on http://localhost:${info.port}`);
      console.info('ListenBrainz keyless public lookup: active');
      if (!config.lastfmApiKey) {
        console.info('Info: LASTFM_API_KEY not set — users can import Last.fm to ListenBrainz (free) and enter their ListenBrainz username.');
      }
      if (!config.geminiApiKey) {
        console.info('Info: GEMINI_API_KEY not set — deterministic storytelling fallback active.');
      }
    },
  );
  // Allow long multi-page Last.fm ingestion runs (up to 4 minutes) without socket drops
  if ('requestTimeout' in server) {
    (server as { requestTimeout: number }).requestTimeout = 240_000;
  }
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
