import { useEffect, useState, type FormEvent } from 'react';
import { Disc3, Sparkles, SlidersHorizontal, Link2, Clock } from 'lucide-react';

export interface UsernameEntryProps {
  initialUsername?: string;
  initialYear: number;
  initialTimezone: string;
  loading: boolean;
  errorMessage?: string | null;
  onSubmit: (params: {
    username: string;
    year: number;
    timezone: string;
    maxPages: number;
    useAi: boolean;
  }) => void;
  onOpenTokenCheck: (token: string) => void;
}

const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Asia/Kolkata',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function UsernameEntry({
  initialUsername = '',
  initialYear,
  initialTimezone,
  loading,
  errorMessage,
  onSubmit,
  onOpenTokenCheck,
}: UsernameEntryProps) {
  const [username, setUsername] = useState(initialUsername);
  const [year, setYear] = useState(initialYear);
  const [timezone, setTimezone] = useState(initialTimezone);
  const [maxPages, setMaxPages] = useState(250);
  const [useAi, setUseAi] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!loading) {
      setElapsedSeconds(0);
      return;
    }
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [loading]);

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 12 }, (_, idx) => currentYear - idx);
  const timezoneChoices = COMMON_TIMEZONES.includes(initialTimezone)
    ? COMMON_TIMEZONES
    : [initialTimezone, ...COMMON_TIMEZONES];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = username.trim();
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{1,14}$/.test(trimmed)) {
      setValidationError(
        'Enter a valid public Last.fm username (2–15 characters: letters, numbers, hyphens, or underscores).',
      );
      return;
    }
    setValidationError(null);
    onSubmit({ username: trimmed, year, timezone, maxPages, useAi });
  };

  const handleTokenSubmit = (e: FormEvent) => {
    e.preventDefault();
    const raw = tokenInput.trim();
    if (!raw) return;
    const match = raw.match(/twin=([a-zA-Z0-9_-]+)/);
    const extracted = match ? match[1] : raw;
    onOpenTokenCheck(extracted);
  };

  return (
    <main className="app-shell">
      <section className="entry-panel" aria-labelledby="entry-heading">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <span
            style={{
              width: 36,
              height: 36,
              borderRadius: '50%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'var(--accent-cobalt)',
              color: '#fff',
            }}
            aria-hidden="true"
          >
            <Disc3 size={18} />
          </span>
          <span style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', fontWeight: 600 }}>
            Last.fm Public Liner Notes
          </span>
        </div>

        <h1 id="entry-heading" className="entry-title">
          Your listening year, pressed to record.
        </h1>
        <p className="entry-subtitle">
          Enter any public Last.fm username. No password or account login required—every statistic
          is computed deterministically from timestamped scrobbles.
        </p>

        <form className="form-grid" onSubmit={handleSubmit} noValidate>
          <div>
            <label htmlFor="lastfm-username" className="field-label">
              Public Last.fm username
            </label>
            <input
              id="lastfm-username"
              name="username"
              type="text"
              autoComplete="username"
              placeholder="e.g. rj"
              className="field-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={loading}
              required
            />
          </div>

          <div className="field-row">
            <div>
              <label htmlFor="wrapped-year" className="field-label">
                Year
              </label>
              <select
                id="wrapped-year"
                className="field-select"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                disabled={loading}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="wrapped-tz" className="field-label">
                Timezone
              </label>
              <select
                id="wrapped-tz"
                className="field-select"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                disabled={loading}
              >
                {timezoneChoices.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            className="btn"
            style={{ justifyContent: 'space-between', borderRadius: 'var(--radius-md)' }}
            onClick={() => setShowAdvanced((s) => !s)}
            aria-expanded={showAdvanced}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <SlidersHorizontal size={16} />
              Pagination depth &amp; storytelling options
            </span>
            <span style={{ fontSize: '0.8rem', color: 'var(--ink-muted)' }}>
              {maxPages} pages
            </span>
          </button>

          {showAdvanced && (
            <div className="sleeve-card" style={{ display: 'grid', gap: 12 }}>
              <div>
                <label htmlFor="max-pages-select" className="field-label">
                  Pagination depth (200 scrobbles per page)
                </label>
                <select
                  id="max-pages-select"
                  className="field-select"
                  value={maxPages}
                  onChange={(e) => setMaxPages(Number(e.target.value))}
                  disabled={loading}
                >
                  <option value={100}>Faster scan — up to 100 pages (20,000 scrobbles)</option>
                  <option value={250}>Full-year default — up to 250 pages (50,000 scrobbles)</option>
                  <option value={500}>Ultra archive — up to 500 pages (100,000 scrobbles)</option>
                </select>
                <p className="field-hint">
                  If your year exceeds this cap, your recap is clearly labelled partial rather than
                  pretending the full year was fetched.
                </p>
              </div>

              <label className="toggle-row">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Sparkles size={16} color="var(--accent-periwinkle)" />
                  <span>AI liner-note narration (Gemini)</span>
                </span>
                <input
                  type="checkbox"
                  checked={useAi}
                  onChange={(e) => setUseAi(e.target.checked)}
                  disabled={loading}
                />
              </label>
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Fetching full scrobble list…' : 'Open Wrapped Story'}
          </button>

          {!loading && (
            <p className="field-hint" style={{ marginTop: 0 }}>
              Every slide is computed from your full timestamped scrobble history (up to{' '}
              {(maxPages * 200).toLocaleString('en-US')} scrobbles). Please plan to wait about{' '}
              <strong>60 seconds</strong> once you start.
            </p>
          )}
        </form>

        {loading && (
          <div
            className="sleeve-card"
            role="status"
            aria-live="polite"
            style={{ marginTop: 14, display: 'grid', gap: 6, borderColor: 'rgba(133, 155, 255, 0.45)' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '0.9rem' }}>
                <Clock size={16} color="var(--accent-periwinkle)" aria-hidden="true" />
                Please wait ~60 seconds
              </span>
              <span className="tabular pill" style={{ fontSize: '0.76rem' }}>
                Elapsed: {elapsedSeconds}s
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
              Fetching your full Last.fm scrobble list page by page (up to {maxPages} pages /{' '}
              {(maxPages * 200).toLocaleString('en-US')} scrobbles) while respecting Last.fm rate
              limits. Keep this tab open until your story opens.
            </p>
          </div>
        )}

        {(validationError || errorMessage) && (
          <div className="status-banner" role="alert">
            {validationError ?? errorMessage}
          </div>
        )}

        <hr style={{ border: 0, borderTop: '1px solid var(--border-subtle)', margin: '20px 0 16px' }} />

        <form onSubmit={handleTokenSubmit} style={{ display: 'flex', gap: 8 }}>
          <label htmlFor="twin-token-input" className="sr-only">
            Personal Listening Twin check-back link or code
          </label>
          <input
            id="twin-token-input"
            type="text"
            className="field-input"
            placeholder="Have a personal Twin link or code?"
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
            disabled={loading}
          />
          <button type="submit" className="btn" disabled={loading || !tokenInput.trim()} aria-label="Check Twin Link">
            <Link2 size={16} />
          </button>
        </form>
      </section>
    </main>
  );
}
