import type { HourBucket, MonthlyScrobbleBucket } from '@shared/types/metrics';

export interface MonthlyTimelineProps {
  months: MonthlyScrobbleBucket[];
  hours: HourBucket[];
  timezone: string;
}

export function MonthlyTimeline({ months, hours, timezone }: MonthlyTimelineProps) {
  const maxMonth = Math.max(1, ...months.map((m) => m.count));
  const maxHour = Math.max(1, ...hours.map((h) => h.count));
  const peakMonth = [...months].sort((a, b) => b.count - a.count)[0];
  const peakHour = [...hours].sort((a, b) => b.count - a.count)[0];

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="sleeve-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, fontSize: '0.82rem' }}>
          <span style={{ fontWeight: 600 }}>Monthly cadence</span>
          <span className="tabular" style={{ color: 'var(--accent-periwinkle)' }}>
            Peak: {peakMonth?.label} ({peakMonth?.count.toLocaleString('en-US')})
          </span>
        </div>

        <div
          role="img"
          aria-label={`Monthly scrobbles bar chart. Peak month was ${peakMonth?.label} with ${peakMonth?.count} scrobbles.`}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(12, 1fr)',
            alignItems: 'end',
            gap: 5,
            height: 112,
          }}
        >
          {months.map((m) => {
            const pct = m.count > 0 ? Math.max(8, Math.round((m.count / maxMonth) * 100)) : 4;
            const isPeak = peakMonth && m.month === peakMonth.month && m.count > 0;
            return (
              <div
                key={m.month}
                title={`${m.label}: ${m.count.toLocaleString('en-US')} scrobbles`}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: 5 }}
              >
                <div
                  style={{
                    width: '100%',
                    height: `${pct}%`,
                    borderRadius: '4px 4px 2px 2px',
                    background: isPeak ? 'var(--accent-periwinkle)' : 'rgba(59, 91, 255, 0.52)',
                  }}
                />
                <span style={{ fontSize: '0.66rem', color: 'var(--ink-muted)' }}>{m.label[0]}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="sleeve-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, fontSize: '0.82rem' }}>
          <span style={{ fontWeight: 600 }}>24h listening clock ({timezone})</span>
          <span className="tabular" style={{ color: 'var(--accent-periwinkle)' }}>
            Peak: {peakHour?.label}
          </span>
        </div>

        <div
          role="img"
          aria-label={`24-hour listening distribution in ${timezone}. Peak hour is ${peakHour?.label} with ${peakHour?.count} scrobbles.`}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(24, 1fr)',
            alignItems: 'end',
            gap: 3,
            height: 64,
          }}
        >
          {hours.map((h) => {
            const pct = h.count > 0 ? Math.max(10, Math.round((h.count / maxHour) * 100)) : 6;
            const isPeak = peakHour && h.hour === peakHour.hour && h.count > 0;
            return (
              <div
                key={h.hour}
                title={`${h.label}: ${h.count.toLocaleString('en-US')} scrobbles`}
                style={{
                  height: `${pct}%`,
                  borderRadius: 2,
                  background: isPeak ? '#f4f6fb' : 'rgba(133, 155, 255, 0.48)',
                }}
              />
            );
          })}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: '0.7rem', color: 'var(--ink-muted)' }}>
          <span>00:00</span>
          <span>06:00</span>
          <span>12:00</span>
          <span>18:00</span>
          <span>23:00</span>
        </div>
      </div>

      {/* Screen-reader accessible table alternative */}
      <table className="sr-only">
        <caption>Monthly scrobbles breakdown</caption>
        <thead>
          <tr>
            <th>Month</th>
            <th>Scrobbles</th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.month}>
              <td>{m.label}</td>
              <td>{m.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
