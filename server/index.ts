import fs from 'node:fs/promises';
import path from 'node:path';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApiApp } from './app.ts';

async function bootstrap() {
  const { app, config, store } = createApiApp();
  await store.init();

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
        console.info(
          'Info: LASTFM_API_KEY not set — users can import Last.fm to ListenBrainz (free) and enter their ListenBrainz username.',
        );
      }
      if (!config.geminiApiKey) {
        console.info('Info: GEMINI_API_KEY not set — deterministic storytelling fallback active.');
      }
    },
  );
  // Allow long multi-page ingestion runs (up to 4 minutes) without socket drops
  if ('requestTimeout' in server) {
    (server as { requestTimeout: number }).requestTimeout = 240_000;
  }
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
