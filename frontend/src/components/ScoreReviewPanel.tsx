/**
 * UX-47: score review — the use case's score history with the governance
 * actions (approve / reject a DRAFT entry; admin only). Non-admins see the
 * same entries with their status and no actions (the API would 403).
 */
import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { ActionButton } from './ActionButton';
import { ConfirmDialog, Skeleton, toast } from './kit';
import { EmptyState } from './workspacePrimitives';
import { scoringApi } from '../lib/scoringApi';
import type { ScoreHistoryEntry } from '../lib/scoringApi';

interface ScoreReviewPanelProps {
  useCaseId: number;
  isAdmin: boolean;
  onChanged?: () => void;
}

const STATUS_BADGE: Record<string, { label: string; bg: string; fg: string }> = {
  draft: { label: 'Draft — awaiting review', bg: 'var(--status-warning-soft)', fg: 'var(--status-warning-on-soft)' },
  approved: { label: 'Approved', bg: 'var(--status-positive-soft)', fg: 'var(--status-positive-on-soft)' },
  rejected: { label: 'Rejected', bg: 'var(--status-negative-soft)', fg: 'var(--status-negative-on-soft)' },
};

const muted: CSSProperties = { color: 'var(--text-muted)', fontSize: 'var(--text-12)', lineHeight: 'var(--lh-12)' };

function formatWhen(value: string | null): string {
  if (!value) return 'Unknown date';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

/** dimension_scores is stored JSON: a list of {name|dimension|key, score}
 *  (current envelope) or a flat {name: score} dict (legacy). */
function dimensionRows(entry: ScoreHistoryEntry): Array<{ name: string; score: number }> {
  const raw = entry.dimension_scores;
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw
      .map((d) => ({ name: String(d.name ?? d.dimension ?? d.key ?? ''), score: Number(d.score) }))
      .filter((d) => d.name && Number.isFinite(d.score));
  }
  return Object.entries(raw)
    .map(([name, score]) => ({ name, score: Number(score) }))
    .filter((d) => Number.isFinite(d.score));
}

export function ScoreReviewPanel({ useCaseId, isAdmin, onChanged }: ScoreReviewPanelProps) {
  const [entries, setEntries] = useState<ScoreHistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rejecting, setRejecting] = useState<ScoreHistoryEntry | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await scoringApi.getHistory(useCaseId);
      setEntries(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load score history.');
    } finally {
      setLoading(false);
    }
  }, [useCaseId]);

  useEffect(() => { void load(); }, [load]);

  const approve = async (entry: ScoreHistoryEntry) => {
    setBusyId(entry.id);
    try {
      await scoringApi.approve(entry.id);
      toast(`Score ${entry.score.toFixed(1)} approved and applied to the use case.`, { tone: 'success' });
      await load();
      onChanged?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Approve failed.', { tone: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const confirmReject = async () => {
    if (!rejecting) return;
    const entry = rejecting;
    setBusyId(entry.id);
    try {
      await scoringApi.reject(entry.id);
      setRejecting(null);
      toast(`Score ${entry.score.toFixed(1)} rejected.`, { tone: 'success' });
      await load();
      onChanged?.();
    } catch (err) {
      setRejecting(null);
      toast(err instanceof Error ? err.message : 'Reject failed.', { tone: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (id: number) => setExpanded((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  if (loading && entries === null) {
    return (
      <div role="status" aria-live="polite" aria-label="Loading score history" style={{ display: 'grid', gap: 'var(--space-2)' }}>
        <Skeleton height={20} />
        <Skeleton height={20} width="70%" />
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" style={{ padding: 'var(--space-3)', background: 'var(--status-negative-soft)', borderLeft: '4px solid var(--status-negative)', borderRadius: 'var(--radius-sm)', display: 'flex', gap: 'var(--space-3)', alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ color: 'var(--status-negative-on-soft)' }}>Could not load score history: {error}</span>
        <ActionButton variant="secondary" density="compact" aria-label="Retry loading score history" onClick={() => void load()}>Retry</ActionButton>
      </div>
    );
  }

  if (!entries || entries.length === 0) {
    return (
      <EmptyState
        compact
        title="No score history yet"
        explanation="Scores appear here once this use case has been scored. Draft scores wait here for admin review."
      />
    );
  }

  return (
    <>
      <ul aria-label="Score history" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 'var(--space-3)' }}>
        {entries.map((entry) => {
          const badge = STATUS_BADGE[entry.status] ?? { label: entry.status, bg: 'var(--neutral-100)', fg: 'var(--neutral-700)' };
          const dims = dimensionRows(entry);
          const open = expanded.has(entry.id);
          const isDraft = entry.status === 'draft';
          return (
            <li key={entry.id} data-testid={`score-history-${entry.id}`} style={{ border: '1px solid var(--divider)', borderRadius: 'var(--radius)', padding: 'var(--space-3)' }}>
              <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ padding: '2px 8px', borderRadius: 'var(--radius)', fontSize: 'var(--text-12)', lineHeight: 'var(--lh-12)', fontWeight: 600, background: badge.bg, color: badge.fg }}>{badge.label}</span>
                <strong style={{ color: 'var(--ink)' }}>{entry.score.toFixed(1)}/100</strong>
                <span style={muted}>
                  {entry.is_manual ? 'Manual' : 'AI'} · {entry.scored_by} · {formatWhen(entry.scored_at)}
                </span>
                {isDraft && isAdmin && (
                  <span style={{ marginLeft: 'auto', display: 'flex', gap: 'var(--space-2)' }}>
                    <ActionButton variant="quiet" density="compact" busy={busyId === entry.id} aria-label={`Approve score ${entry.score.toFixed(1)} from ${formatWhen(entry.scored_at)}`} onClick={() => void approve(entry)}>Approve</ActionButton>
                    <ActionButton variant="danger" density="compact" disabled={busyId === entry.id} aria-label={`Reject score ${entry.score.toFixed(1)} from ${formatWhen(entry.scored_at)}`} onClick={() => setRejecting(entry)}>Reject</ActionButton>
                  </span>
                )}
              </div>
              {dims.length > 0 && (
                <ul aria-label="Dimension scores" style={{ listStyle: 'none', margin: 'var(--space-2) 0 0', padding: 0, display: 'flex', flexWrap: 'wrap', gap: 'var(--space-1) var(--space-3)' }}>
                  {dims.map((d) => (
                    <li key={d.name} style={{ fontSize: 'var(--text-12)', lineHeight: 'var(--lh-12)', color: 'var(--text-secondary)' }}>
                      {d.name}: <strong>{d.score.toFixed(1)}</strong>
                    </li>
                  ))}
                </ul>
              )}
              {entry.reasoning && (
                <div style={{ marginTop: 'var(--space-2)' }}>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => toggle(entry.id)}
                    style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--brand-700)', fontSize: 'var(--text-12)', lineHeight: 'var(--lh-12)' }}
                  >
                    {open ? 'Hide reasoning' : 'Show reasoning'}
                  </button>
                  {open && <p style={{ margin: 'var(--space-2) 0 0', color: 'var(--text-secondary)', fontSize: 'var(--text-14)', lineHeight: 'var(--lh-14)', whiteSpace: 'pre-wrap' }}>{entry.reasoning}</p>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={rejecting !== null}
        title="Reject this draft score?"
        consequence={rejecting ? `The draft score ${rejecting.score.toFixed(1)} will be marked rejected and will not be applied to the use case.` : ''}
        confirmLabel="Reject score"
        confirmVariant="danger"
        busy={rejecting !== null && busyId === rejecting.id}
        onConfirm={() => void confirmReject()}
        onCancel={() => setRejecting(null)}
      />
    </>
  );
}
