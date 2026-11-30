/** Read-only, admin-only queue of placeholder accounts and their current owners. */
import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { api, getAuthIsAdmin } from '../lib/api';
import { usePageTitle } from './kit';
import { ListPager, useListPager } from './ListPager';
import type { OwnershipReviewItem } from '../types/use_case';

interface CustomerOwnershipProps {
  /** Open a customer's dashboard (sets the selected customer + view). */
  onOpenCustomer?: (name: string) => void;
}

const cardStyle: CSSProperties = {
  background: 'var(--neutral-0)', borderRadius: 'var(--radius)',
  boxShadow: 'var(--shadow-card)', padding: '16px 20px',
};
const headingCellStyle: CSSProperties = {
  padding: '12px 16px', textAlign: 'left', fontSize: '0.85rem',
  fontWeight: 600, color: 'var(--neutral-500)',
};
const cellStyle: CSSProperties = { padding: '12px 16px', verticalAlign: 'middle' };

export function CustomerOwnership({ onOpenCustomer }: CustomerOwnershipProps) {
  usePageTitle('Customer Ownership · S-A-I-L');
  const isAdmin = getAuthIsAdmin();
  const [items, setItems] = useState<OwnershipReviewItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const rev = await api.getOwnershipReview();
      setItems(rev.items);
      setLoaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load the customer ownership queue');
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    void load();
  }, [isAdmin, load]);

  const pager = useListPager(items);

  if (!isAdmin) return null;

  return (
    <div style={{ padding: '24px', maxWidth: '1100px', margin: '0 auto' }}>
      <div style={{ marginBottom: '20px' }}>
        <h1 style={{ margin: '0 0 4px 0', fontSize: '1.5rem', color: 'var(--ink)' }}>Customer Ownership</h1>
        <p style={{ margin: 0, color: 'var(--neutral-500)', fontSize: '0.9rem' }}>
          Placeholder accounts — no named owner recorded.
        </p>
      </div>

      {error && (
        <div role="alert" aria-live="assertive" style={{ padding: '10px 14px', background: 'var(--status-negative-soft)', color: 'var(--status-negative)', borderLeft: '4px solid var(--status-negative)', marginBottom: '16px', fontWeight: 500 }}>
          {error}
        </div>
      )}

      {!loaded ? (
        <div role="status" style={{ padding: '40px', textAlign: 'center', color: 'var(--neutral-500)' }}>Loading customer ownership…</div>
      ) : items.length === 0 ? (
        <div style={cardStyle}>
          <p style={{ margin: 0, textAlign: 'center', color: 'var(--neutral-500)' }}>No accounts awaiting ownership review.</p>
        </div>
      ) : (
        <div style={{ ...cardStyle, padding: '8px 20px 16px 20px' }}>
          <ListPager {...pager.pagerProps} ariaLabel="Accounts per page" />
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--divider)' }}>
                  <th style={headingCellStyle}>Account</th>
                  <th style={headingCellStyle}>Temporary owner</th>
                </tr>
              </thead>
              <tbody>
                {pager.visible.map((item) => (
                  <tr key={item.customer_id} style={{ borderBottom: '1px solid var(--neutral-100)' }}>
                    <td style={cellStyle}>
                      <div style={{ fontWeight: 600, color: 'var(--ink)' }}>
                        {item.name}
                        {onOpenCustomer && (
                          <button
                           
                            aria-label={`Open ${item.name}`}
                            onClick={() => onOpenCustomer(item.name)}
                            style={{ marginLeft: '8px', background: 'none', border: 'none', color: 'var(--brand-700)', cursor: 'pointer', fontSize: '0.8rem', textDecoration: 'underline' }}
                          >
                            open →
                          </button>
                        )}
                      </div>
                    </td>
                    <td style={{ ...cellStyle, color: 'var(--neutral-500)', fontSize: '0.85rem' }}>
                      {item.current_owner || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default CustomerOwnership;
