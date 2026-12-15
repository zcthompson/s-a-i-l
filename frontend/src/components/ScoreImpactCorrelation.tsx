/**
 * EN7: Score–impact correlation (GET /api/analytics/correlations/) — the
 * Pearson coefficient between readiness score and estimated impact over
 * the scoped scored use cases. The route answers 200 with {error} when
 * nothing is scored; that renders the shared empty state.
 */
import { useEffect, useState } from 'react';
import { api, type ScoreImpactCorrelation as CorrelationData } from '../lib/api';
import { Skeleton } from './kit';
import { EmptyState } from './workspacePrimitives';

const statLabel: React.CSSProperties = { fontSize: 'var(--text-12)', color: 'var(--neutral-500)' };
const statValue: React.CSSProperties = { fontSize: 'var(--text-16)', fontWeight: 600, color: 'var(--ink)' };

export function ScoreImpactCorrelation({ customerId }: { customerId: number | null }) {
  const [data, setData] = useState<CorrelationData | null>(null);
  const [state, setState] = useState<'loading' | 'error' | null>('loading');

  useEffect(() => {
    let cancelled = false;
    setState('loading');
    Promise.resolve()
      .then(() => api.getCorrelations(customerId ?? undefined))
      .then((d) => { if (!cancelled) { setData(d ?? null); setState(null); } })
      .catch(() => { if (!cancelled) setState('error'); });
    return () => { cancelled = true; };
  }, [customerId]);

  const empty = !data || data.error || typeof data.correlation !== 'number';
  return (
    <section aria-label="Score–impact correlation" style={{ marginTop: 'var(--space-5)' }}>
      <h3 style={{ margin: '0 0 var(--space-3)', fontSize: 'var(--text-16)', color: 'var(--neutral-700)' }}>Score–impact correlation</h3>
      {state === 'loading' && <Skeleton height={48} />}
      {state === 'error' && <div role="alert" style={{ color: 'var(--status-negative)' }}>Could not load the score–impact correlation.</div>}
      {state === null && empty && (
        <EmptyState compact title="No scored use cases to correlate." explanation="Score use cases with impact estimates to see how readiness relates to value." />
      )}
      {state === null && !empty && data && (
        <div>
          <div style={{ display: 'flex', gap: 'var(--space-5)', flexWrap: 'wrap' }}>
            <div><div style={statLabel}>Correlation (r)</div><div style={statValue}>{data.correlation!.toFixed(3)}</div></div>
            <div><div style={statLabel}>R²</div><div style={statValue}>{(data.r_squared ?? 0).toFixed(3)}</div></div>
            <div><div style={statLabel}>Mean score</div><div style={statValue}>{data.mean_score ?? '—'}</div></div>
            <div><div style={statLabel}>Mean impact</div><div style={statValue}>${(data.mean_impact ?? 0).toLocaleString()}</div></div>
          </div>
          {data.interpretation && <p style={{ margin: 'var(--space-3) 0 0', color: 'var(--ink)' }}>{data.interpretation}</p>}
          <p style={{ margin: 'var(--space-2) 0 0', ...statLabel }}>
            n = {data.sample_size ?? 0} scored use cases. Small samples are unstable, and correlation is not causation.
          </p>
        </div>
      )}
    </section>
  );
}
