import { useState, type FormEvent } from 'react';
import { Copy, Check, RefreshCw, UserPlus } from 'lucide-react';
import type { TwinComparison, TwinSearchResult } from '@shared/types/twin';
import { compareTwinUsers, fetchTwinCheckByToken, type DataSource } from '@/api/client';
import { TwinBreakdownCard } from './TwinBreakdownCard';

export interface ListeningTwinSlideProps {
  username: string;
  source: DataSource;
  year: number;
  initialTwin: TwinSearchResult;
  onTwinUpdated: (twin: TwinSearchResult) => void;
}

export function ListeningTwinSlide({
  username,
  source,
  year,
  initialTwin,
  onTwinUpdated,
}: ListeningTwinSlideProps) {
  const [twin, setTwin] = useState<TwinSearchResult>(initialTwin);
  const [copied, setCopied] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const [friendName, setFriendName] = useState('');
  const [friendLoading, setFriendLoading] = useState(false);
  const [friendComparison, setFriendComparison] = useState<TwinComparison | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const personalUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${twin.personalPath}`
      : twin.personalPath;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(personalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMsg('Copy failed — select and copy the link manually.');
    }
  };

  const handleRecheck = async () => {
    setRechecking(true);
    setErrorMsg(null);
    try {
      const res = await fetchTwinCheckByToken(twin.personalToken);
      setTwin(res.twin);
      onTwinUpdated(res.twin);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to recheck Twin database.');
    } finally {
      setRechecking(false);
    }
  };

  const handleFriendCompare = async (e: FormEvent) => {
    e.preventDefault();
    const target = friendName.trim();
    if (!target) return;
    setFriendLoading(true);
    setErrorMsg(null);
    try {
      const result = await compareTwinUsers({ userA: username, userB: target, source, year });
      setFriendComparison(result);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not compare that profile.');
    } finally {
      setFriendLoading(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {twin.status === 'matched' && twin.match ? (
        <TwinBreakdownCard comparison={twin.match} />
      ) : (
        <div className="sleeve-card" style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="pill pill-partial">
              {twin.status === 'pending_early_tester'
                ? `Tester #${twin.userIndex} of ${twin.earlyTesterThreshold}`
                : `Listener #${twin.userIndex} · Unique so far`}
            </span>
            <span style={{ fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
              Pool: {twin.poolSize} {twin.poolSize === 1 ? 'profile' : 'profiles'}
            </span>
          </div>

          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
            {twin.message}
          </p>

          <div
            style={{
              padding: 10,
              borderRadius: 'var(--radius-sm)',
              background: '#0b0e17',
              border: '1px solid var(--border-subtle)',
              display: 'grid',
              gap: 8,
            }}
          >
            <div style={{ fontSize: '0.76rem', color: 'var(--ink-muted)' }}>
              Your personal check-back link
            </div>
            <div
              style={{
                fontSize: '0.78rem',
                wordBreak: 'break-all',
                color: 'var(--accent-periwinkle)',
              }}
            >
              {personalUrl}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn" style={{ flex: 1, minHeight: 38, fontSize: '0.82rem' }} onClick={handleCopyLink}>
                {copied ? <Check size={14} /> : <Copy size={14} />}
                <span>{copied ? 'Copied' : 'Copy personal link'}</span>
              </button>
              <button
                type="button"
                className="btn"
                style={{ minHeight: 38, fontSize: '0.82rem' }}
                onClick={handleRecheck}
                disabled={rechecking}
              >
                <RefreshCw size={14} />
                <span>{rechecking ? 'Checking…' : 'Recheck'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {twin.status === 'matched' && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            padding: '8px 12px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border-subtle)',
            background: 'rgba(13, 16, 25, 0.7)',
            fontSize: '0.78rem',
          }}
        >
          <span>Personal link (#{twin.userIndex}):</span>
          <button type="button" className="btn" style={{ minHeight: 32, padding: '4px 10px', fontSize: '0.76rem' }} onClick={handleCopyLink}>
            {copied ? <Check size={12} /> : <Copy size={12} />}
            <span>{copied ? 'Copied' : 'Copy link'}</span>
          </button>
        </div>
      )}

      <form onSubmit={handleFriendCompare} style={{ display: 'flex', gap: 8 }}>
        <label htmlFor="friend-username-input" className="sr-only">
          Compare directly with another public Last.fm username
        </label>
        <input
          id="friend-username-input"
          type="text"
          className="field-input"
          style={{ minHeight: 40, fontSize: '0.86rem' }}
          placeholder="Compare with a friend's username…"
          value={friendName}
          onChange={(e) => setFriendName(e.target.value)}
          disabled={friendLoading}
        />
        <button
          type="submit"
          className="btn"
          style={{ minHeight: 40, padding: '8px 12px', fontSize: '0.84rem' }}
          disabled={friendLoading || !friendName.trim()}
        >
          <UserPlus size={15} />
          <span>{friendLoading ? '…' : 'Compare'}</span>
        </button>
      </form>

      {errorMsg && (
        <div className="status-banner" style={{ marginTop: 0 }} role="alert">
          {errorMsg}
        </div>
      )}

      {friendComparison && <TwinBreakdownCard comparison={friendComparison} />}
    </div>
  );
}
