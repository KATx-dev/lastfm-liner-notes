import { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { Download, Share2, Check } from 'lucide-react';
import type { WrappedAnalytics } from '@shared/types/metrics';
import type { TwinSearchResult } from '@shared/types/twin';
import { ArtworkTile } from '../story/ArtworkTile';

export interface ShareCardProps {
  analytics: WrappedAnalytics;
  twin: TwinSearchResult;
}

export function ShareCard({ analytics, twin }: ShareCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const { profile, year, coverage, metrics } = analytics;
  const topArtist = metrics.topArtists.value[0];
  const topTracks = metrics.topTracks.value.slice(0, 3);
  const archetype = metrics.listeningPersonality.value.archetype;

  const handleDownloadPng = async () => {
    if (!cardRef.current) return;
    setExporting(true);
    setExportError(null);
    try {
      const dataUrl = await toPng(cardRef.current, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: '#090b10',
      });
      const link = document.createElement('a');
      link.download = `${profile.username}-${year}-wrapped.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      setExportError('PNG export failed (likely cross-origin image block). Use Copy Summary instead.');
    } finally {
      setExporting(false);
    }
  };

  const handleCopySummary = async () => {
    const lines = [
      `${profile.displayName || profile.username} — ${year} Last.fm Liner Notes`,
      `${metrics.scrobbleCount.value.toLocaleString('en-US')} scrobbles · ${metrics.activeDays.value} active days · ${metrics.uniqueArtists.value} artists`,
      topArtist ? `Top artist: ${topArtist.name} (${topArtist.playcount} plays)` : '',
      `Personality: ${archetype}`,
      twin.match
        ? `Listening Twin: ${twin.match.userB.username} (${twin.match.overallScorePercent}% overlap)`
        : `Listener #${twin.userIndex} · Coverage: ${coverage.status} (${coverage.requestedRange.timezone})`,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 1800);
    } catch {
      setExportError('Clipboard copy unavailable in this browser context.');
    }
  };

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div
        ref={cardRef}
        style={{
          padding: 18,
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-strong)',
          background:
            'radial-gradient(circle at 18% 12%, rgba(59, 91, 255, 0.34), transparent 55%), #0c101b',
          display: 'grid',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <div style={{ fontSize: '0.72rem', color: 'var(--accent-periwinkle)', fontWeight: 700 }}>
              {year} LAST.FM LINER NOTES
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem', fontWeight: 700 }}>
              {profile.displayName || profile.username}
            </div>
          </div>
          <span className="pill" style={{ fontSize: '0.72rem' }}>
            {archetype}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <ArtworkTile
            src={topArtist?.imageUrl}
            alt={topArtist ? `${topArtist.name} artwork` : 'No artist artwork'}
            label={topArtist?.name ?? profile.username}
            size={68}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.74rem', color: 'var(--ink-muted)' }}>Most spun artist</div>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.2rem',
                fontWeight: 700,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {topArtist?.name ?? 'None recorded'}
            </div>
            {topArtist && (
              <div className="tabular" style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                {topArtist.playcount.toLocaleString('en-US')} scrobbles
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          <div style={{ padding: 8, borderRadius: 8, background: 'rgba(255,255,255,0.04)' }}>
            <div className="tabular" style={{ fontWeight: 700, fontSize: '1.05rem' }}>
              {metrics.scrobbleCount.value.toLocaleString('en-US')}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>Scrobbles</div>
          </div>
          <div style={{ padding: 8, borderRadius: 8, background: 'rgba(255,255,255,0.04)' }}>
            <div className="tabular" style={{ fontWeight: 700, fontSize: '1.05rem' }}>
              {metrics.uniqueArtists.value.toLocaleString('en-US')}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>Artists</div>
          </div>
          <div style={{ padding: 8, borderRadius: 8, background: 'rgba(255,255,255,0.04)' }}>
            <div className="tabular" style={{ fontWeight: 700, fontSize: '1.05rem' }}>
              {metrics.activeDays.value}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>Active days</div>
          </div>
        </div>

        {topTracks.length > 0 && (
          <div style={{ display: 'grid', gap: 4 }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
              Top tracks
            </div>
            {topTracks.map((t, idx) => (
              <div
                key={t.key}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 8,
                  fontSize: '0.8rem',
                }}
              >
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {idx + 1}. {t.name} — {t.artistName}
                </span>
                <span className="tabular" style={{ color: 'var(--ink-muted)', flexShrink: 0 }}>
                  {t.playcount}
                </span>
              </div>
            ))}
          </div>
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '0.68rem',
            color: 'var(--ink-muted)',
            borderTop: '1px solid var(--border-subtle)',
            paddingTop: 8,
          }}
        >
          <span>
            {coverage.status === 'partial' ? 'Partial history' : 'Complete window'} ·{' '}
            {coverage.requestedRange.timezone}
          </span>
          <span>
            {twin.match
              ? `Twin: ${twin.match.userB.username} (${twin.match.overallScorePercent}%)`
              : `Listener #${twin.userIndex}`}
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="btn btn-primary" style={{ flex: 1 }} onClick={handleDownloadPng} disabled={exporting}>
          <Download size={16} />
          <span>{exporting ? 'Rendering…' : 'Save PNG'}</span>
        </button>
        <button type="button" className="btn" onClick={handleCopySummary}>
          {copiedSummary ? <Check size={16} /> : <Share2 size={16} />}
          <span>{copiedSummary ? 'Copied' : 'Copy text'}</span>
        </button>
      </div>

      {exportError && (
        <div className="status-banner" style={{ marginTop: 0 }} role="alert">
          {exportError}
        </div>
      )}
    </div>
  );
}
