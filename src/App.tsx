import { useEffect, useRef, useState } from 'react';
import {
  ClientApiError,
  fetchHealth,
  fetchTwinCheckByToken,
  fetchWrappedBundle,
  type DataSource,
  type TwinCheckResponse,
  type WrappedBundleResponse,
} from './api/client';
import { UsernameEntry } from './components/entry/UsernameEntry';
import { WrappedStory } from './components/story/WrappedStory';
import { PersonalTwinCheckView } from './components/twin/PersonalTwinCheckView';

function detectLocalTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function getInitialTwinTokenFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('twin');
}

export function App() {
  const defaultYear = new Date().getFullYear();
  const defaultTz = detectLocalTimezone();

  const [bundle, setBundle] = useState<WrappedBundleResponse | null>(null);
  const [twinCheck, setTwinCheck] = useState<TwinCheckResponse | null>(null);
  const [defaultSource, setDefaultSource] = useState<DataSource>('listenbrainz');
  const [lastfmConfigured, setLastfmConfigured] = useState(false);
  const [lastQuery, setLastQuery] = useState<{
    username: string;
    source: DataSource;
    year: number;
    timezone: string;
    maxPages: number;
    useAi: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal)
      .then((h) => {
        setLastfmConfigured(h.lastfmConfigured);
        setDefaultSource(h.defaultSource);
      })
      .catch(() => {
        // Default to ListenBrainz if health check is unavailable
      });
    return () => controller.abort();
  }, []);

  const startAbortable = (): AbortController => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    return controller;
  };

  const handleLoadWrapped = async (params: {
    username: string;
    source: DataSource;
    year: number;
    timezone: string;
    maxPages: number;
    useAi: boolean;
    refresh?: boolean;
  }) => {
    const controller = startAbortable();
    setLoading(true);
    setError(null);
    setLastQuery(params);

    try {
      const data = await fetchWrappedBundle({
        ...params,
        signal: controller.signal,
      });
      setTwinCheck(null);
      setBundle(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(
        err instanceof ClientApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to load Wrapped right now.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleOpenTokenCheck = async (token: string) => {
    const controller = startAbortable();
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTwinCheckByToken(token, controller.signal);
      setBundle(null);
      setTwinCheck(data);
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.set('twin', token);
        window.history.replaceState({}, '', url.toString());
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(
        err instanceof ClientApiError
          ? err.message
          : 'Could not open that personal Twin link.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const token = getInitialTwinTokenFromUrl();
    if (token) {
      void handleOpenTokenCheck(token);
    }
    return () => abortRef.current?.abort();
  }, []);

  const resetHome = () => {
    abortRef.current?.abort();
    setBundle(null);
    setTwinCheck(null);
    setError(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('twin');
      window.history.replaceState({}, '', url.toString());
    }
  };

  if (twinCheck) {
    return (
      <PersonalTwinCheckView
        data={twinCheck}
        refreshing={loading}
        onRefresh={() => void handleOpenTokenCheck(twinCheck.twin.personalToken)}
        onOpenFullWrapped={(username, year, timezone) =>
          void handleLoadWrapped({
            username,
            source: lastQuery?.source ?? defaultSource,
            year,
            timezone,
            maxPages: 250,
            useAi: true,
          })
        }
        onBackHome={resetHome}
      />
    );
  }

  if (bundle) {
    return (
      <WrappedStory
        bundle={bundle}
        source={lastQuery?.source ?? defaultSource}
        refreshing={loading}
        onRefresh={() => {
          if (lastQuery) {
            void handleLoadWrapped({ ...lastQuery, refresh: true });
          }
        }}
        onLoadDeeperHistory={
          lastQuery && lastQuery.maxPages < 500
            ? () => {
                void handleLoadWrapped({
                  ...lastQuery,
                  maxPages: 500,
                  refresh: true,
                });
              }
            : undefined
        }
        onBackHome={resetHome}
      />
    );
  }

  return (
    <UsernameEntry
      initialUsername={lastQuery?.username}
      initialSource={lastQuery?.source ?? defaultSource}
      lastfmConfigured={lastfmConfigured}
      initialYear={lastQuery?.year ?? defaultYear}
      initialTimezone={lastQuery?.timezone ?? defaultTz}
      loading={loading}
      errorMessage={error}
      onSubmit={(params) => void handleLoadWrapped(params)}
      onOpenTokenCheck={(token) => void handleOpenTokenCheck(token)}
    />
  );
}
