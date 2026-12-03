import { CheckCircle2, AlertTriangle, HelpCircle } from 'lucide-react';
import type { DataFreshness, FetchCoverage } from '@shared/types/domain';

export interface DataCoverageNoticeProps {
  coverage: FetchCoverage;
  freshness: DataFreshness;
  onOpenMethodology: () => void;
}

export function DataCoverageNotice({
  coverage,
  freshness,
  onOpenMethodology,
}: DataCoverageNoticeProps) {
  const isComplete = coverage.status === 'complete';
  const Icon =
    coverage.status === 'complete'
      ? CheckCircle2
      : coverage.status === 'partial'
        ? AlertTriangle
        : HelpCircle;

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
      }}
    >
      <span className={`pill ${isComplete ? 'pill-complete' : 'pill-partial'}`}>
        <Icon size={14} aria-hidden="true" />
        <span>
          {isComplete
            ? `Complete coverage (${coverage.pagesFetched} ${coverage.pagesFetched === 1 ? 'page' : 'pages'})`
            : `Partial coverage (${coverage.pagesFetched}/${coverage.totalPagesReported} pages)`}
        </span>
      </span>

      <button
        type="button"
        onClick={onOpenMethodology}
        className="pill"
        style={{ cursor: 'pointer', color: 'var(--ink-secondary)' }}
      >
        <span>{coverage.requestedRange.timezone}</span>
        <span aria-hidden="true">·</span>
        <span>{freshness.cacheHit ? 'Cached' : 'Live'}</span>
      </button>
    </div>
  );
}
