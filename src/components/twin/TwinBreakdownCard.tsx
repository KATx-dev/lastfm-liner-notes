import type { TwinComparison } from '@shared/types/twin';
import { HelpCircle } from 'lucide-react';
import { useState } from 'react';

export interface TwinBreakdownCardProps {
  comparison: TwinComparison;
}

export function TwinBreakdownCard({ comparison }: TwinBreakdownCardProps) {
  const [showFormula, setShowFormula] = useState(false);
  const { components } = comparison;

  return (
    <div className="sleeve-card" style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div>
          <div style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
            {comparison.periodLabel} · {comparison.formulaVersion}
          </div>
          <div style={{ fontSize: '1.05rem', fontWeight: 700 }}>
            {comparison.userA.username} &amp; {comparison.userB.username}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div
            className="tabular"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '2rem',
              fontWeight: 800,
              lineHeight: 1,
              color: 'var(--accent-periwinkle)',
            }}
          >
            {comparison.overallScorePercent}%
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
            {comparison.confidence} confidence
          </div>
        </div>
      </div>

      {comparison.strongestSharedArtist && (
        <div
          style={{
            padding: '8px 10px',
            borderRadius: 'var(--radius-sm)',
            background: 'rgba(59, 91, 255, 0.16)',
            border: '1px solid rgba(133, 155, 255, 0.35)',
            fontSize: '0.84rem',
          }}
        >
          Strongest shared anchor: <strong>{comparison.strongestSharedArtist.name}</strong> (
          {Math.round(comparison.strongestSharedArtist.userAShare * 100)}% vs{' '}
          {Math.round(comparison.strongestSharedArtist.userBShare * 100)}% share)
        </div>
      )}

      <div style={{ display: 'grid', gap: 6, fontSize: '0.8rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Artist overlap (weighted / Jaccard)</span>
          <span className="tabular">
            {Math.round(components.weightedArtistOverlap * 100)}% /{' '}
            {Math.round(components.artistJaccard * 100)}%
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Track overlap (weighted / Jaccard)</span>
          <span className="tabular">
            {Math.round(components.weightedTrackOverlap * 100)}% /{' '}
            {Math.round(components.trackJaccard * 100)}%
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span>Rank correlation (Spearman)</span>
          <span className="tabular">
            {components.rankSimilarity === null
              ? 'Omitted (<5 shared)'
              : `${Math.round(components.rankSimilarity * 100)}%`}
          </span>
        </div>
      </div>

      {comparison.sharedArtists.length > 0 && (
        <div>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ink-secondary)', marginBottom: 4 }}>
            Shared artists ({comparison.sharedArtists.length})
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {comparison.sharedArtists.map((a) => (
              <span key={a.name} className="pill" style={{ fontSize: '0.75rem' }}>
                {a.name}
              </span>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: '0.78rem' }}>
        <div>
          <div style={{ color: 'var(--ink-muted)', marginBottom: 3 }}>Distinctive to {comparison.userA.username}</div>
          <div>
            {comparison.distinctiveForA.slice(0, 3).map((d) => d.name).join(', ') || 'None in sample'}
          </div>
        </div>
        <div>
          <div style={{ color: 'var(--ink-muted)', marginBottom: 3 }}>Distinctive to {comparison.userB.username}</div>
          <div>
            {comparison.distinctiveForB.slice(0, 3).map((d) => d.name).join(', ') || 'None in sample'}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setShowFormula((s) => !s)}
        style={{
          background: 'transparent',
          border: 0,
          padding: 0,
          color: 'var(--accent-periwinkle)',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          fontSize: '0.78rem',
          textAlign: 'left',
        }}
        aria-expanded={showFormula}
      >
        <HelpCircle size={14} aria-hidden="true" />
        <span>How this is calculated</span>
      </button>

      {showFormula && (
        <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', display: 'grid', gap: 4 }}>
          <div>{comparison.explanation}</div>
          <div>{comparison.confidenceReason}</div>
          {components.omittedComponents.length > 0 && (
            <div>Renormalized because: {components.omittedComponents.join('; ')}</div>
          )}
        </div>
      )}
    </div>
  );
}
