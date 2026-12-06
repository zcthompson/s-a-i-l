/**
 * Deep ingest panel (Intelligence secondary rail).
 *
 * The endpoint normalizes AND applies in one request: there is no server-side
 * staging, so the confirmation happens before the POST and the report shown
 * afterwards is a record of what happened. Evidence and reasons are verbatim.
 */
import { useRef, useState } from 'react';
import { ActionButton } from './ActionButton';
import { Banner, ConfirmDialog } from './kit';
import { api } from '../lib/api';
import type { DeepIngestItem, DeepIngestOutcome, DeepIngestReport } from '../types/deepIngest';

interface Props {
  customerId: number;
  allowWrite?: boolean;
}

// Backend limits. It counts the labelled text ("notes: …") in code points.
const MAX_EVIDENCE_CHARS = 60_000;
const MAX_NOTES_CHARS = MAX_EVIDENCE_CHARS - 'notes: '.length;
const MAX_SOURCE_REF_CHARS = 500;

const PROVENANCE_LABELS: Record<string, string> = {
  explicit: 'Verified', derived: 'Inferred', suggested: 'Needs confirmation',
};
const KIND_LABELS: Record<string, string> = {
  stakeholder: 'Contact', technology: 'Technology', customer_fact: 'Profile fact',
};
const OUTCOMES: Record<DeepIngestOutcome, { label: string; color: string }> = {
  applied: { label: 'Applied', color: 'var(--status-positive)' },
  skipped: { label: 'Skipped — not applied', color: 'var(--status-warning)' },
  suggested: { label: 'Suggested — not applied', color: 'var(--neutral-600)' },
};

const inputStyle: React.CSSProperties = {
  padding: '8px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', fontSize: 'var(--text-14)', background: 'var(--neutral-0)',
};
const labelStyle: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', gap: '4px', fontSize: 'var(--text-12)', color: 'var(--neutral-600)',
};
const cardStyle: React.CSSProperties = {
  background: 'var(--neutral-0)', borderRadius: 'var(--radius)', padding: '16px', boxShadow: 'var(--shadow-card)', marginBottom: '12px',
};

function ReportItem({ item }: { item: DeepIngestItem }) {
  const outcome = OUTCOMES[item.outcome];
  const values = Object.entries(item.normalized)
    .filter(([, value]) => value !== null && value !== '')
    .map(([field, value]) => `${field}: ${String(value)}`);
  return (
    <li data-testid={`deep-ingest-item-${item.knowledge_item_id}`} style={{ ...cardStyle, fontSize: 'var(--text-14)', display: 'grid', gap: '4px', overflowWrap: 'anywhere' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <span><strong>{item.name}</strong> · {KIND_LABELS[item.kind] ?? item.kind}</span>
        <strong style={{ color: outcome.color }}>{outcome.label}</strong>
      </div>
      <div style={{ color: 'var(--neutral-600)' }}>
        Score {item.score}/10 · Rank {item.rank} · Provenance: {PROVENANCE_LABELS[item.provenance] ?? item.provenance}
        {item.confidence !== null && ` · Confidence ${Math.round(item.confidence * 100)}%`}
      </div>
      {item.reason && <div>Reason: {item.reason}</div>}
      {values.length > 0 && <div>Normalized from evidence: {values.join('; ')}</div>}
      <blockquote style={{ margin: 0, paddingLeft: '10px', borderLeft: '3px solid var(--divider)', whiteSpace: 'pre-wrap' }}>{item.evidence}</blockquote>
    </li>
  );
}

export function DeepIngestPanel({ customerId, allowWrite = false }: Props) {
  const [evidence, setEvidence] = useState('');
  const [sourceRef, setSourceRef] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<DeepIngestReport | null>(null);
  const inFlight = useRef(false);

  const length = Array.from(evidence).length;
  const tooLong = length > MAX_NOTES_CHARS;

  const review = () => {
    setError(evidence.trim() ? null : 'Paste some evidence first.');
    if (evidence.trim() && !tooLong) setConfirming(true);
  };

  const submit = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setConfirming(false);
    setBusy(true);
    setError(null);
    setReport(null);
    try {
      setReport(await api.deepIngest(customerId, {
        contacts: [], technologies: [], profile_facts: {},
        notes: evidence, source_ref: sourceRef.trim() || null,
      }));
      setEvidence('');
      setSourceRef('');
    } catch (e: any) {
      const message = e?.message || 'Deep ingest failed';
      // No status (dropped connection), 500 or 504: items may have been written.
      const unknown = !e?.status || e.status === 500 || e.status === 504;
      setError(unknown ? `${message} — the ingest may still have been applied; check Knowledge before retrying.` : message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <div data-testid="deep-ingest-panel">
      <div style={{ marginBottom: '16px' }}>
        <h2 style={{ margin: 0, fontSize: 'var(--text-16)', color: 'var(--ink)' }}>Deep ingest</h2>
        <div style={{ fontSize: 'var(--text-12)', color: 'var(--neutral-500)' }}>
          Normalize and score pasted research. Supported items are applied to this customer; the rest are kept as evidence for review.
        </div>
      </div>

      {error && <Banner tone="error">{error}</Banner>}

      {allowWrite ? (
        <div style={{ ...cardStyle, display: 'grid', gap: '12px' }}>
          <label style={labelStyle}>
            Research evidence *
            <textarea style={{ ...inputStyle, resize: 'vertical' }} rows={12} value={evidence} disabled={busy}
              aria-invalid={tooLong || undefined} onChange={(e) => setEvidence(e.target.value)} />
          </label>
          <div role={tooLong ? 'alert' : undefined} style={{ fontSize: '0.75rem', color: tooLong ? 'var(--status-negative)' : 'var(--neutral-500)' }}>
            {length.toLocaleString('en-US')} / {MAX_NOTES_CHARS.toLocaleString('en-US')} characters
            {tooLong && ' — too long. Shorten the evidence or split it into several ingests.'}
          </div>
          <label style={labelStyle}>
            Source reference (optional)
            <input style={inputStyle} value={sourceRef} disabled={busy} maxLength={MAX_SOURCE_REF_CHARS} onChange={(e) => setSourceRef(e.target.value)} />
          </label>
          <div>
            <ActionButton busy={busy} disabled={tooLong} onClick={review}>Normalize &amp; apply</ActionButton>
          </div>
          {busy && <div role="status" style={{ fontSize: 'var(--text-12)' }}>Normalizing evidence — this can take a few minutes.</div>}
        </div>
      ) : (
        <div style={cardStyle}>Deep ingest is available to administrators and sales managers with edit rights on this customer.</div>
      )}

      <ConfirmDialog
        open={confirming}
        title="Apply this evidence?"
        consequence="Supported items are written to this customer immediately, without a draft step. Suggested and skipped items are kept as evidence only. A report follows."
        confirmLabel="Confirm & apply"
        onConfirm={() => void submit()}
        onCancel={() => setConfirming(false)}
      />

      {report && (
        <section aria-label="Deep ingest report">
          <h3 style={{ margin: '0 0 4px', fontSize: '1rem' }}>Ingest report</h3>
          <div role="status" data-testid="deep-ingest-counts" style={{ fontSize: 'var(--text-14)' }}>
            {report.counts.total} total · {report.counts.applied} applied · {report.counts.skipped} skipped · {report.counts.suggested} suggested
          </div>
          <div style={{ fontSize: 'var(--text-12)', color: 'var(--neutral-500)', marginBottom: '12px' }}>
            {report.source_ref && <div>Source: {report.source_ref}</div>}
            Applied means a record was created or matched. On a matched record, not every normalized value is necessarily written.
          </div>
          {report.items.length === 0
            ? <div>No items were found in the evidence.</div>
            : <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>{report.items.map((item) => <ReportItem key={item.knowledge_item_id} item={item} />)}</ul>}
        </section>
      )}
    </div>
  );
}
