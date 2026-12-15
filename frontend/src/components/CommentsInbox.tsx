/**
 * UX-51 / EN5: the cross-account Comments thread inbox. Queries the use-case
 * list route server-side (search, customer_id, skip/limit) in pages of 50
 * with an explicit "Load more" — the old inbox read only the first 100.
 */
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { UseCase } from '../types/use_case';
import { Skeleton } from './kit';
import { ActionButton } from './ActionButton';
import { EmptyState } from './workspacePrimitives';

export const COMMENTS_PAGE_SIZE = 50;

const controlStyle: React.CSSProperties = {
  padding: '8px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)',
  fontSize: 'var(--text-14)', background: 'var(--neutral-0)', color: 'var(--ink)',
};

export function CommentsInbox({ onOpen }: { onOpen: (uc: UseCase) => void }) {
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customers, setCustomers] = useState<{ id: number; name: string }[]>([]);
  const [threads, setThreads] = useState<UseCase[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [status, setStatus] = useState<'loading' | 'error' | null>('loading');
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => api.listCustomers())
      .then(rows => { if (!cancelled && Array.isArray(rows)) setCustomers(rows.map(r => ({ id: r.id, name: r.name }))); })
      .catch(() => { /* filter stays "All customers" */ });
    return () => { cancelled = true; };
  }, []);

  // ~300ms debounce on the search box.
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);

  const params = (skip: number) => ({
    status: '', skip, limit: COMMENTS_PAGE_SIZE,
    ...(search ? { search } : {}),
    ...(customerId ? { customer_id: customerId } : {}),
  });

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setError(null);
    (async () => {
      try {
        const page = await api.list(params(0));
        if (cancelled) return;
        setThreads(page);
        setHasMore(page.length === COMMENTS_PAGE_SIZE);
        setStatus(null);
      } catch (err) {
        if (cancelled) return;
        setStatus('error');
        setError(err instanceof Error ? err.message : 'Failed to load use cases');
      }
    })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- params() derives from search/customerId
  }, [search, customerId]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const page = await api.list(params(threads.length));
      setThreads(prev => [...prev, ...page]);
      setHasMore(page.length === COMMENTS_PAGE_SIZE);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load more threads');
    } finally {
      setLoadingMore(false);
    }
  };

  const filtered = search !== '' || customerId !== '';

  return (
    <div style={{ padding: 'var(--space-5)', maxWidth: '760px', margin: '0 auto', width: '100%' }}>
      <p style={{ color: 'var(--neutral-500)', marginBottom: 'var(--space-4)' }}>
        Pick a use case to open its comment thread. Threads span every customer you have access to.
      </p>
      <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', marginBottom: 'var(--space-4)' }}>
        <input type="search" aria-label="Search comment threads" placeholder="Search use cases…"
          value={searchText} onChange={(e) => setSearchText(e.target.value)}
          style={{ ...controlStyle, flex: '1 1 240px', minWidth: 0 }} />
        <select aria-label="Filter comment threads by customer" value={customerId}
          onChange={(e) => setCustomerId(e.target.value)} style={controlStyle}>
          <option value="">All customers</option>
          {customers.map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
        </select>
      </div>
      {status === 'loading' && (
        <div role="status" aria-live="polite" aria-label="Loading comment threads" style={{ display: 'grid', gap: 'var(--space-3)' }}>
          <Skeleton height={64} /><Skeleton height={64} /><Skeleton height={64} />
        </div>
      )}
      {status === 'error' && (
        <div role="alert" aria-live="assertive">{error}</div>
      )}
      {status === null && threads.length === 0 && (
        filtered
          ? <EmptyState title="No use cases match these filters." explanation="Clear the search or choose another customer." />
          : <EmptyState title="No use cases are available to display a comment thread." explanation="Open a customer workspace to create a use case and start a conversation." />
      )}
      {status === null && threads.length > 0 && (
        <>
          <p role="status" style={{ fontSize: 'var(--text-12)', color: 'var(--neutral-500)', margin: '0 0 var(--space-2)' }}>
            {threads.length} thread{threads.length === 1 ? '' : 's'} loaded
          </p>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 'var(--space-2)' }}>
            {threads.map(uc => {
              // EN20: assessment labels already lead with the customer name —
              // show it once (the assessment label alone) in that case.
              const context = uc.assessment_name
                ? (uc.customer_name && uc.assessment_name.startsWith(uc.customer_name)
                  ? uc.assessment_name
                  : `${uc.customer_name ?? 'Unknown customer'} · ${uc.assessment_name}`)
                : (uc.customer_name ?? 'Unknown customer');
              return (
              <li key={uc.id}>
                <button type="button"
                  aria-label={`Open comments for ${uc.title}${uc.customer_name ? `, ${uc.customer_name}` : ''}`}
                  onClick={() => onOpen(uc)}
                  style={{ width: '100%', textAlign: 'left', padding: '12px 16px', background: 'var(--neutral-0)', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', cursor: 'pointer' }}>
                  <span style={{ display: 'block', fontWeight: 600, color: 'var(--ink)' }}>{uc.title}</span>
                  <span style={{ display: 'block', fontSize: 'var(--text-12)', color: 'var(--neutral-500)', marginTop: '2px' }}>
                    {context}
                  </span>
                </button>
              </li>
              );
            })}
          </ul>
          {error && <div role="alert" style={{ marginTop: 'var(--space-2)', color: 'var(--status-negative)' }}>{error}</div>}
          {hasMore && (
            <div style={{ marginTop: 'var(--space-3)' }}>
              <ActionButton variant="secondary" busy={loadingMore} onClick={loadMore}>Load more</ActionButton>
            </div>
          )}
        </>
      )}
    </div>
  );
}
