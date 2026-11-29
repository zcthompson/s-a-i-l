/**
 * UX-47: admin scoring-dimension governance — the canonical dimensions and
 * weights the scorer uses, the stored config rows for a version, and a form
 * to create a new version (POST is admin only; 409 when the version exists).
 */
import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { ActionButton } from './ActionButton';
import { Field, Skeleton, toast } from './kit';
import { EmptyState } from './workspacePrimitives';
import { scoringApi } from '../lib/scoringApi';
import type { DimensionConfig, DimensionInfo, ScoringApiError } from '../lib/scoringApi';

const card: CSSProperties = { background: 'var(--neutral-0)', borderRadius: 'var(--radius)', border: '1px solid var(--divider)', padding: 'var(--space-5)', marginBottom: 'var(--space-4)' };
const heading: CSSProperties = { margin: '0 0 var(--space-3)', fontSize: 'var(--text-16)', lineHeight: 'var(--lh-16)', color: 'var(--ink)' };
const cell: CSSProperties = { padding: 'var(--space-2) var(--space-3)', textAlign: 'left', borderBottom: '1px solid var(--divider)' };
const input: CSSProperties = { padding: 'var(--space-2)', border: '1px solid var(--border-control)', borderRadius: 'var(--radius-sm)', fontSize: 'var(--text-14)' };

function LoadError({ message, onRetry, what }: { message: string; onRetry: () => void; what: string }) {
  return (
    <div role="alert" style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center', flexWrap: 'wrap', color: 'var(--status-negative-on-soft)' }}>
      <span>Could not load {what}: {message}</span>
      <ActionButton variant="secondary" density="compact" aria-label={`Retry loading ${what}`} onClick={onRetry}>Retry</ActionButton>
    </div>
  );
}

export function AdminDimensionConfig() {
  const [dimensions, setDimensions] = useState<DimensionInfo[] | null>(null);
  const [dimError, setDimError] = useState<string | null>(null);
  const [version, setVersion] = useState('1');
  const [configs, setConfigs] = useState<DimensionConfig[] | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);

  const [newVersion, setNewVersion] = useState('');
  const [newName, setNewName] = useState('');
  const [newWeight, setNewWeight] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadDimensions = useCallback(async () => {
    setDimError(null);
    setDimensions(null);
    try { setDimensions(await scoringApi.getDimensions()); } catch (err) {
      setDimError(err instanceof Error ? err.message : 'Request failed');
    }
  }, []);

  const loadConfigs = useCallback(async (v: string) => {
    setConfigError(null);
    setConfigs(null);
    try { setConfigs(await scoringApi.getDimensionConfigs(v)); } catch (err) {
      setConfigError(err instanceof Error ? err.message : 'Request failed');
    }
  }, []);

  useEffect(() => { void loadDimensions(); }, [loadDimensions]);
  useEffect(() => { void loadConfigs(version); }, [loadConfigs, version]);

  const weight = Number(newWeight);
  // Bug hunt M-2: a weight is a fraction — block anything outside (0, 1]
  // before it reaches the API (the server also 422s out-of-range values).
  const weightOutOfRange = newWeight.trim() !== '' && (!Number.isFinite(weight) || weight <= 0 || weight > 1);
  const canSubmit = newVersion.trim() !== '' && newName.trim() !== '' && newWeight.trim() !== ''
    && Number.isFinite(weight) && weight > 0 && weight <= 1 && !saving;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setFormError(null);
    try {
      const created = await scoringApi.createDimensionConfig({ version: newVersion.trim(), name: newName.trim(), weight });
      toast(`Created dimension config version ${created?.version ?? newVersion.trim()}.`, { tone: 'success' });
      setNewName(''); setNewWeight('');
      if (version === newVersion.trim()) void loadConfigs(version); else setVersion(newVersion.trim());
      setNewVersion('');
    } catch (err) {
      const status = (err as ScoringApiError).status;
      const message = err instanceof Error ? err.message : 'Request failed';
      setFormError(
        status === 409 ? `${message}. Choose a new version id.`
          : status === 403 ? 'Admin access is required to create dimension versions.'
            : message,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <section aria-labelledby="scoring-dims-heading" style={card}>
        <h2 id="scoring-dims-heading" style={heading}>Scoring dimensions</h2>
        <p style={{ margin: '0 0 var(--space-3)', color: 'var(--text-secondary)', fontSize: 'var(--text-14)', lineHeight: 'var(--lh-14)' }}>
          The dimensions and weights the scorer applies today.
        </p>
        {dimError ? <LoadError message={dimError} onRetry={() => void loadDimensions()} what="scoring dimensions" />
          : dimensions === null ? (
            <div role="status" aria-label="Loading scoring dimensions" style={{ display: 'grid', gap: 'var(--space-2)' }}><Skeleton height={20} /><Skeleton height={20} width="60%" /></div>
          ) : dimensions.length === 0 ? (
            <EmptyState compact title="No dimensions" explanation="The scorer reports no dimensions." />
          ) : (
            <table aria-label="Scoring dimensions" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-14)' }}>
              <thead><tr><th style={cell}>Dimension</th><th style={cell}>Weight</th></tr></thead>
              <tbody>
                {dimensions.map((d) => (
                  <tr key={d.name}><td style={cell}>{d.name}</td><td style={cell}>{Math.round(d.weight * 100)}%</td></tr>
                ))}
              </tbody>
            </table>
          )}
      </section>

      <section aria-labelledby="scoring-configs-heading" style={card}>
        <h2 id="scoring-configs-heading" style={heading}>Dimension config versions</h2>
        <div style={{ maxWidth: '240px', marginBottom: 'var(--space-3)' }}>
          <Field label="Version to view">
            <input value={version} onChange={(e) => setVersion(e.target.value)} style={input} />
          </Field>
        </div>
        {configError ? <LoadError message={configError} onRetry={() => void loadConfigs(version)} what="dimension configs" />
          : configs === null ? (
            <div role="status" aria-label="Loading dimension configs"><Skeleton height={20} /></div>
          ) : configs.length === 0 ? (
            <EmptyState compact title={`No active config for version ${version}`} explanation="Create a version below to record a dimension configuration." />
          ) : (
            <table aria-label="Dimension config versions" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-14)' }}>
              <thead><tr><th style={cell}>Version</th><th style={cell}>Dimension</th><th style={cell}>Weight</th><th style={cell}>Created</th></tr></thead>
              <tbody>
                {configs.map((c) => (
                  <tr key={c.id}>
                    <td style={cell}>{c.version}</td>
                    <td style={cell}>{c.name}</td>
                    <td style={cell}>{c.weight}</td>
                    <td style={cell}>{c.created_at ? new Date(c.created_at).toLocaleString() : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </section>

      <section aria-labelledby="scoring-create-heading" style={card}>
        <h2 id="scoring-create-heading" style={heading}>Create a new version</h2>
        <form onSubmit={(e) => void submit(e)} aria-label="Create dimension config version" style={{ display: 'grid', gap: 'var(--space-3)', maxWidth: '420px' }}>
          <Field label="Version id" required help="Must be new; an existing version id is refused.">
            <input value={newVersion} onChange={(e) => setNewVersion(e.target.value)} style={input} />
          </Field>
          <Field label="Dimension name" required>
            <input value={newName} onChange={(e) => setNewName(e.target.value)} style={input} />
          </Field>
          <Field label="Weight" required
            help={weightOutOfRange ? undefined : 'A fraction, e.g. 0.2 for 20%.'}
            error={weightOutOfRange ? 'Weight must be greater than 0 and at most 1 (0.2 = 20%).' : undefined}>
            <input type="number" step="0.01" min="0.01" max="1" value={newWeight} onChange={(e) => setNewWeight(e.target.value)} style={input} />
          </Field>
          {formError && <p role="alert" style={{ margin: 0, color: 'var(--status-negative)', fontSize: 'var(--text-14)', lineHeight: 'var(--lh-14)' }}>{formError}</p>}
          <div>
            <ActionButton type="submit" variant="primary" busy={saving} disabled={!canSubmit}>Create version</ActionButton>
          </div>
        </form>
      </section>
    </div>
  );
}
