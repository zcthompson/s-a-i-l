import { useState } from 'react';
import { api } from '../lib/api';
import { Banner, ConfirmDialog, toast } from './kit';
export function DealPromotion({ customerId, attentionId, vendor, allowed, onOpen, linkedDealId }: {
  customerId: number; attentionId?: string; vendor?: { import_id: number; opportunity_number: string };
  linkedDealId?: number | null;
  allowed: boolean; onOpen?: (id: number) => void;
}) {
  const [dealId, setDealId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const promote = async () => {
    setConfirming(false);
    setBusy(true); setError('');
    try {
      const result = await api.promoteDeal(customerId, vendor ? { vendor } : { attention_id: attentionId });
      setDealId(result.deal.id);
      toast(result.created ? 'Deal created.' : 'Existing deal linked.', { tone: 'success' });
      onOpen?.(result.deal.id);
    }
    catch (error) { setError(error instanceof Error ? error.message : 'Deal creation unavailable'); }
    finally { setBusy(false); }
  };
  const selectedId = dealId ?? linkedDealId;
  if (!allowed && !selectedId) return null;
  return <div style={{ marginTop: 8 }}>
    {selectedId ? <button type="button" onClick={() => onOpen?.(selectedId!)}>Open linked deal #{selectedId}</button>
      : <button type="button" disabled={busy} onClick={() => setConfirming(true)}>{busy ? 'Creating…' : 'Create a deal?'}</button>}
    {error && <Banner tone="error">{error}</Banner>}
    <ConfirmDialog open={confirming} title="Create linked deal?"
      consequence="A rep-maintained deal will be linked to this evidence. Vendor amounts will remain separate."
      confirmLabel="Create linked deal" onCancel={() => setConfirming(false)} onConfirm={() => void promote()} />
  </div>;
}
