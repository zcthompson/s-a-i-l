import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Banner, ConfirmDialog, Field, toast } from './kit';
import { ActionButton } from './ActionButton';
import type { PipelineStage } from '../types/deals';
const blank = () => ({ key: '', label: '', stage_class: 'open', position: '10', probability: '', active: true, remap: '' });
// V29: explicit integer parsing — Number('') is 0, which must not pass.
const INTEGER = /^-?\d+$/;
export function PipelineStageSettings({ onChanged }: { onChanged: () => void }) {
  const [stages, setStages] = useState<PipelineStage[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState(blank());
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmRetire, setConfirmRetire] = useState(false);
  const load = useCallback(async () => {
    try {
      setStages(await api.listPipelineStages(true));
      setLoadError(''); // V30: a successful (re)load clears the earlier failure
    } catch (error) { setLoadError(error instanceof Error ? error.message : 'Stage settings unavailable'); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const set = (key: keyof ReturnType<typeof blank>, value: string | boolean) => setForm(previous => ({ ...previous, [key]: value }));
  const save = async (retireConfirmed = false) => {
    if (busy) return;
    setError('');
    const position = form.position.trim();
    const probabilityText = form.probability.trim();
    const probability = probabilityText === '' ? null : Number(probabilityText);
    if (!form.label.trim() || !INTEGER.test(position) || probability !== null && (!INTEGER.test(probabilityText) || probability < 0 || probability > 100)) return setError('Provide a label, integer position and probability from 0 to 100, or leave probability blank.');
    if (editing && !form.active && !retireConfirmed) { setConfirmRetire(true); return; }
    setBusy(true);
    try {
      if (editing) await api.updatePipelineStage(editing, { label: form.label.trim(), position: Number(position), default_probability: probability, active: form.active, ...(form.remap ? { remap_to_stage_id: Number(form.remap) } : {}) });
      else await api.createPipelineStage({ key: form.key, label: form.label.trim(), stage_class: form.stage_class, position: Number(position), default_probability: probability });
      const created = !editing;
      // EN10: the draft is cleared only after a fulfilled save; a failure keeps it.
      setEditing(null); setForm(blank()); await load(); onChanged();
      toast(created ? 'Stage created.' : 'Stage updated.', { tone: 'success' });
    } catch (error) { setError(error instanceof Error ? error.message : 'Stage save failed'); }
    finally { setBusy(false); }
  };
  const startEdit = (stage: PipelineStage) => {
    if (busy) return; // EN10: never swap the draft under a pending save
    setError('');
    setEditing(stage.id);
    setForm({ key: stage.key, label: stage.label, stage_class: stage.stage_class, position: String(stage.position), probability: stage.default_probability == null ? '' : String(stage.default_probability), active: stage.active, remap: '' });
  };
  return <section aria-label="Pipeline stage administration" className="crm-surface">
    <h3>Pipeline stages · all accounts</h3>
    <ConfirmDialog
      open={confirmRetire}
      title="Retire this stage for all accounts?"
      consequence="Deals will move to the chosen stage."
      confirmLabel="Retire stage"
      confirmVariant="danger"
      onCancel={() => setConfirmRetire(false)}
      onConfirm={() => { setConfirmRetire(false); void save(true); }}
    />
    <p style={{ fontSize: 'var(--text-14)', color: 'var(--text-muted)' }}>Stage probability is a suggestion. Retiring a used stage requires an active replacement of the same class.</p>
    {loadError && <Banner tone="error">{loadError} <ActionButton variant="secondary" density="compact" onClick={() => void load()}>Retry stages</ActionButton></Banner>}
    {/* EN17: structured stage list; active vs retired is a visible status chip. */}
    <ul aria-label="Pipeline stages" style={{ listStyle: 'none', margin: 'var(--space-3) 0', padding: 0, display: 'grid', gap: 'var(--space-2)' }}>
      {stages.map(stage => (
        <li key={stage.id} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap', padding: 'var(--space-2) var(--space-3)', border: '1px solid var(--divider)', borderRadius: 'var(--radius-sm)', background: stage.active ? 'var(--neutral-0)' : 'var(--neutral-50)', opacity: stage.active ? 1 : 0.8 }}>
          <strong style={{ flex: '1 1 160px', color: stage.active ? 'var(--ink)' : 'var(--text-muted)' }}>{stage.label}</strong>
          <span style={{ fontSize: 'var(--text-12)', color: 'var(--text-muted)' }}>{stage.stage_class} · position {stage.position}</span>
          <span
            data-testid={`stage-status-${stage.id}`}
            data-status={stage.active ? 'active' : 'retired'}
            style={{ fontSize: 'var(--text-12)', fontWeight: 600, padding: '2px 8px', borderRadius: 'var(--radius-pill)', background: stage.active ? 'var(--status-positive-soft)' : 'var(--neutral-100)', color: stage.active ? 'var(--status-positive)' : 'var(--neutral-500)' }}
          >
            {stage.active ? 'active' : 'retired'}
          </span>
          <ActionButton variant="quiet" density="compact" disabled={busy} aria-label={`Edit ${stage.label}`} onClick={() => startEdit(stage)}>Edit {stage.label}</ActionButton>
        </li>
      ))}
    </ul>
    <form onSubmit={event => { event.preventDefault(); void save(); }} className="crm-list-controls">
      <h4 style={{ flexBasis: '100%', margin: 0 }}>{editing ? 'Edit stage' : 'New stage'}</h4>
      {error && <div role="alert" style={{ flexBasis: '100%', color: 'var(--status-negative)', fontSize: 'var(--text-14)' }}>{error}</div>}
      {!editing && <Field label="Stable key"><input required aria-label="Stage key" pattern="[a-z][a-z0-9_]*" value={form.key} onChange={event => set('key', event.target.value)} /></Field>}
      <Field label="Label"><input required aria-label="Stage label" value={form.label} onChange={event => set('label', event.target.value)} /></Field>
      <Field label="Class"><select aria-label="Stage class" disabled={!!editing} value={form.stage_class} onChange={event => set('stage_class', event.target.value)}>{['open', 'won', 'lost'].map(value => <option key={value}>{value}</option>)}</select></Field>
      <Field label="Position"><input aria-label="Stage position" type="number" step="1" value={form.position} onChange={event => set('position', event.target.value)} /></Field>
      <Field label="Suggested probability"><input aria-label="Stage suggested probability" type="number" min="0" max="100" value={form.probability} onChange={event => set('probability', event.target.value)} /></Field>
      {editing && <><label><input type="checkbox" checked={form.active} onChange={event => set('active', event.target.checked)} />Active stage</label>
        {!form.active && <Field label="Replacement"><select aria-label="Replacement stage" value={form.remap} onChange={event => set('remap', event.target.value)}><option value="">Select if stage is in use</option>{stages.filter(stage => stage.active && stage.id !== editing && stage.stage_class === form.stage_class).map(stage => <option key={stage.id} value={stage.id}>{stage.label}</option>)}</select></Field>}</>}
      <ActionButton type="submit" busy={busy}>{busy ? 'Saving…' : 'Save stage'}</ActionButton>
      <ActionButton variant="secondary" disabled={busy} onClick={() => { setEditing(null); setForm(blank()); setError(''); }}>Cancel stage edit</ActionButton>
    </form>
  </section>;
}
