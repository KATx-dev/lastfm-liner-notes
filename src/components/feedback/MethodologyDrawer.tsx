import { useEffect } from 'react';
import { X } from 'lucide-react';
import type { WrappedAnalytics } from '@shared/types/metrics';
import type { StoryNarration } from '@shared/types/story';

export interface MethodologyDrawerProps {
  analytics: WrappedAnalytics;
  narration: StoryNarration;
  open: boolean;
  onClose: () => void;
}

export function MethodologyDrawer({
  analytics,
  narration,
  open,
  onClose,
}: MethodologyDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const { coverage, freshness, metrics } = analytics;
  const metricList = [
    metrics.scrobbleCount,
    metrics.uniqueArtists,
    metrics.uniqueAlbums,
    metrics.uniqueTracks,
    metrics.activeDays,
    metrics.listeningDiversity,
    metrics.repeatIntensity,
  ];

  return (
    <div
      className="drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="methodology-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="drawer-panel">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 14,
          }}
        >
          <h2 id="methodology-title" style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.25rem' }}>
            Data provenance &amp; methodology
          </h2>
          <button type="button" className="btn" onClick={onClose} aria-label="Close methodology">
            <X size={16} />
          </button>
        </div>

        <div className="sleeve-card" style={{ display: 'grid', gap: 8, fontSize: '0.86rem', marginBottom: 14 }}>
          <div>
            <strong>Reporting window:</strong> {coverage.requestedRange.from} to {coverage.requestedRange.to} (
            {coverage.requestedRange.timezone})
          </div>
          <div>
            <strong>Coverage status:</strong> {coverage.status.toUpperCase()} — fetched{' '}
            {coverage.pagesFetched} of {coverage.totalPagesReported || coverage.pagesFetched} pages (
            {coverage.eligibleScrobbles.toLocaleString('en-US')} eligible completed scrobbles;{' '}
            <code>nowPlaying</code> excluded).
          </div>
          {coverage.fetchedRange?.oldestTimestamp && (
            <div>
              <strong>Observed timestamps:</strong> {coverage.fetchedRange.oldestTimestamp} →{' '}
              {coverage.fetchedRange.newestTimestamp}
            </div>
          )}
          {coverage.reason && (
            <div style={{ color: '#fde68a' }}>
              <strong>Limitation:</strong> {coverage.reason}
            </div>
          )}
          <div>
            <strong>Fetched at:</strong> {new Date(freshness.fetchedAt).toLocaleString()} (
            {freshness.cacheHit ? 'Served from short-TTL cache' : 'Fresh Last.fm read'})
          </div>
          <div>
            <strong>Storytelling mode:</strong>{' '}
            {narration.source === 'gemini'
              ? `Gemini (${narration.model}) grounded strictly on verified metric IDs`
              : 'Deterministic template narration (non-AI fallback)'}
          </div>
        </div>

        <h3 style={{ margin: '0 0 8px', fontSize: '0.95rem' }}>Metric audit ledger</h3>
        <div style={{ display: 'grid', gap: 8 }}>
          {metricList.map((m) => (
            <div key={m.id} className="ranked-row" style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', fontSize: '0.86rem' }}>
                <strong>{m.label}</strong>
                <span className="tabular" style={{ color: 'var(--accent-periwinkle)' }}>
                  {typeof m.value === 'number'
                    ? m.value.toLocaleString('en-US')
                    : JSON.stringify(m.value)}
                </span>
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
                ID: <code>{m.id}</code> · Method: <code>{m.method}</code> · Records: {m.sourceRecordCount}
              </div>
              {m.caveat && <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>{m.caveat}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
