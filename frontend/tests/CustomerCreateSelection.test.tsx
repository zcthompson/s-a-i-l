/**
 * Regression test for the UX-27 customer deep-link switch (W2):
 *
 * Home loads the customer rows (id ↔ name) ONCE per view visit. A customer
 * created after that load is in the dashboard's fresh list but NOT in
 * Home's rows. Selecting it writes the URL with the name fallback
 * (?customer=<name>) because no id is known. The URL→state effect must
 * consume that OWN write by raw-name comparison — resolving the name
 * against the stale rows yields null and would clear the fresh selection
 * (the "land on the new customer" contract).
 */
import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { Home } from '../src/pages/Home';

beforeAll(() => {
  if (typeof Element !== 'undefined' && !Element.prototype.scrollTo) {
    Element.prototype.scrollTo = function () { return undefined; };
  }
});

const { existing, created } = vi.hoisted(() => {
  const existing = {
    id: 7,
    name: 'Energy Test Company',
    description: 'Customer created during testing',
    vertical: 'Energy & Utilities',
    created_at: '2026-08-29T01:08:44Z',
    updated_at: '2026-08-29T01:08:44Z',
    use_case_count: 1,
    departments: ['Operations'],
    total_impact: 0,
  };
  const created = {
    id: 8,
    name: 'New Customer Co',
    description: '',
    vertical: null,
    created_at: '2026-08-30T01:00:00Z',
    updated_at: '2026-08-30T01:00:00Z',
    use_case_count: 0,
    departments: [],
    total_impact: null,
  };
  return { existing, created };
});

vi.hoisted(() => {
  let calls = 0;
  // Empirically (and by effect order) Home's rows load fires first
  // (stale: no new customer); the dashboard's own list load fires second
  // (fresh: includes the new customer).
  const listCustomers = () => {
    calls += 1;
    return Promise.resolve(calls === 1 ? [existing] : [existing, created]);
  };
  const methods: Record<string, (...args: any[]) => Promise<any>> = {
    listCustomers,
    getCustomer: (id: number) => Promise.resolve(id === 8 ? { ...created, use_case_count: 0 } : { ...existing, use_case_count: 1 }),
    getCustomerUseCases: () => Promise.resolve([]),
    listVerticals: () => Promise.resolve({ verticals: [], departments_by_vertical: {} }),
    listDepartments: () => Promise.resolve([]),
    listAssessments: () => Promise.resolve([]),
    checkAccess: () => Promise.resolve({ has_access: true, permission_level: 'owner' }),
    getNotifications: () => Promise.resolve([]),
    getMyCustomers: () => Promise.resolve([]),
    list: () => Promise.resolve([]),
    getComments: () => Promise.resolve([]),
  };
  const fallback = () => Promise.resolve([]);
  const stub: any = new Proxy({}, {
    get: (_t, prop) => (typeof prop === 'string' && methods[prop] ? methods[prop] : fallback),
  });
  (globalThis as any).__sailApiStub = { stub, listCustomers };
});

vi.mock('../src/lib/api', () => ({
  api: (globalThis as any).__sailApiStub.stub,
  clearAuth: vi.fn(),
  getAuthUsername: () => 'admin',
  getAuthIsAdmin: () => false,
  getAuthSalesRole: () => 'sales_manager',
}));
vi.mock('../src/lib/websocket', () => ({
  ws: { connect: vi.fn(), disconnect: vi.fn(), subscribe: vi.fn(() => vi.fn()) },
}));

afterEach(() => {
  cleanup();
});

function UrlProbe() {
  const location = useLocation();
  return <span data-testid="url">{location.search}</span>;
}

describe('selection written with the name fallback (stale Home rows)', () => {
  it('a just-created customer is selected and the selection survives the URL round-trip', async () => {
    render(
      <MemoryRouter initialEntries={['/?view=customers']}>
        <Home />
        <UrlProbe />
      </MemoryRouter>,
    );
    // The dashboard's fresh list contains the new customer (second list call).
    const row = await screen.findByRole('button', { name: 'Select customer New Customer Co' }, { timeout: 8000 });
    fireEvent.click(row);
    const heading = await screen.findByRole('heading', { level: 1, name: /New Customer Co/ }, { timeout: 8000 });
    expect(heading).toBeTruthy();
    // The URL carries the name fallback (Home's rows are stale — no id).
    await waitFor(() => {
      const params = new URLSearchParams(document.querySelector('[data-testid="url"]')!.textContent!);
      expect(params.get('customer')).toBe('New Customer Co');
      expect(params.get('customer_id')).toBeNull();
    });
    // Flush the URL→state effect: the OWN name write must be consumed, not
    // resolved against the stale rows (which would clear the selection).
    await act(async () => { await new Promise(r => setTimeout(r, 50)); });
    expect(screen.getByRole('heading', { level: 1, name: /New Customer Co/ })).toBeTruthy();
  }, 15000);
});

describe('customer-create deep link (bug hunt L-4)', () => {
  it('?view=customer-create&customer_id= restores the selection on load', async () => {
    render(
      <MemoryRouter initialEntries={['/?view=customer-create&customer_id=7']}>
        <Home />
        <UrlProbe />
      </MemoryRouter>,
    );
    // Home's rows load resolves the id to a name and applies the selection —
    // the create view used to skip that step (gated on view === 'customers'),
    // so a reload of the post-create URL lost the selection.
    const heading = await screen.findByRole('heading', { level: 1, name: /Energy Test Company/ }, { timeout: 8000 });
    expect(heading).toBeTruthy();
    await waitFor(() => {
      const params = new URLSearchParams(document.querySelector('[data-testid="url"]')!.textContent!);
      expect(params.get('view')).toBe('customer-create');
      expect(params.get('customer_id')).toBe('7');
    });
  }, 15000);
});
