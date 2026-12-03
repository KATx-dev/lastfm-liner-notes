import { ArrowLeft, RefreshCw } from 'lucide-react';
import type { TwinCheckResponse } from '@/api/client';
import { TwinBreakdownCard } from './TwinBreakdownCard';

export interface PersonalTwinCheckViewProps {
  data: TwinCheckResponse;
  refreshing: boolean;
  onRefresh: () => void;
  onOpenFullWrapped: (username: string, year: number, timezone: string) => void;
  onBackHome: () => void;
}

export function PersonalTwinCheckView({
  data,
  refreshing,
  onRefresh,
  onOpenFullWrapped,
  onBackHome,
}: PersonalTwinCheckViewProps) {
  const { profile, twin } = data;

  return (
    <main className="app-shell">
      <section className="entry-panel" style={{ maxWidth: 520, display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <button type="button" className="btn" style={{ minHeight: 38 }} onClick={onBackHome}>
            <ArrowLeft size={15} />
            <span>Home</span>
          </button>
          <button type="button" className="btn" style={{ minHeight: 38 }} onClick={onRefresh} disabled={refreshing}>
            <RefreshCw size={15} />
            <span>{refreshing ? 'Checking…' : 'Check DB again'}</span>
          </button>
        </div>

        <div>
          <span className="pill" style={{ marginBottom: 8 }}>
            Listener #{twin.userIndex} · {profile.year} Wrapped
          </span>
          <h1 className="entry-title" style={{ fontSize: '1.65rem' }}>
            {profile.displayName || profile.username}&apos;s Listening Twin
          </h1>
          <p className="entry-subtitle" style={{ marginBottom: 0 }}>
            {profile.scrobbleCount.toLocaleString('en-US')} scrobbles · {profile.archetype} · Database pool:{' '}
            {twin.poolSize} {twin.poolSize === 1 ? 'profile' : 'profiles'}
          </p>
        </div>

        {twin.status === 'matched' && twin.match ? (
          <TwinBreakdownCard comparison={twin.match} />
        ) : (
          <div className="sleeve-card" style={{ display: 'grid', gap: 8 }}>
            <strong>
              {twin.status === 'pending_early_tester'
                ? `Still counting early Wrappeds (#${twin.userIndex} of ${twin.earlyTesterThreshold})`
                : `Unique profile so far (Listener #${twin.userIndex})`}
            </strong>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-secondary)' }}>
              {twin.message}
            </p>
          </div>
        )}

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onOpenFullWrapped(profile.username, profile.year, profile.timezone)}
        >
          Replay {profile.username}&apos;s {profile.year} Wrapped Story
        </button>
      </section>
    </main>
  );
}
