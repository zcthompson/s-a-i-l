/**
 * Bug hunt L-6: the customer workspace (both states) used to keep the static
 * index title and — in the no-selection state — had no h1 at all, breaking
 * the app's one-h1 + "<Label> · S-A-I-L" title convention.
 */
import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Home } from '../src/pages/Home';

beforeAll(() => {
  if (typeof Element !== 'undefined' && !Element.prototype.scrollTo) {
    Element.prototype.scrollTo = function () { return undefined; };
  }
});

const { customer } = vi.hoisted(() => ({
  customer: {
    id: 7,
    name: 'Energy Test Company',
    description: 'Customer created during testing',
    vertical: 'Energy & Utilities',
    created_at: '2026-08-29T01:08:44Z',
    updated_at: '2026-08-29T01:08:44Z',
    use_case_count: 1,
    departments: ['Operations'],
    total_impact: 0,
  },
}));

const { apiStub } = vi.hoisted(() => {
  const statsShape = {
    total_use_cases: 0,
    average_score: 0,
    by_department: {},
    by_status: {},
    impact_summary: { total_impact: 0, total_savings: 0, total_revenue: 0 },
    top_use_cases: [],
  };
  const methods: Record<string, (...args: any[]) => Promise<any>> = {
    getWorkspaceActions: () => Promise.resolve({ customer_id: customer.id, capabilities: { use_case: true } }),
    aggregateStats: () => Promise.resolve(statsShape),
    impactMatrix: () => Promise.resolve({ points: [], quadrants: {} }),
    deptComparison: () => Promise.resolve({ departments: [] }),
    getCustomersStats: () => Promise.resolve(null),
    listCustomers: () => Promise.resolve([customer]),
    getCustomer: () => Promise.resolve({ ...customer, use_case_count: 1 }),
    getCustomerUseCases: () => Promise.resolve([]),
    listVerticals: () => Promise.resolve({ verticals: [], departments_by_vertical: {} }),
    listDepartments: () => Promise.resolve([]),
    listAssessments: () => Promise.resolve([]),
    checkAccess: () => Promise.resolve({ has_access: true, permission_level: 'owner' }),
    getNotifications: () => Promise.resolve([]),
    getMyCustomers: () => Promise.resolve([]),
    list: () => Promise.resolve([]),
    getComments: () => Promise.resolve([]),
    getAccountWorkspace: () =>
      Promise.resolve({
        customer_id: customer.id,
        generated_at: '2026-09-09T00:00:00Z',
        method: 'deterministic_account_workspace',
        opportunities: [],
      }),
    getAccountTimeline: () =>
      Promise.resolve({
        customer_id: customer.id,
        qbr: { last_qbr_date: null, cadence_days: 90, next_qbr_due: null, state: 'not_recorded', days_until: null },
        items: [],
        next_cursor: null,
        more: false,
      }),
    getCustomerIntelligenceGraph: () =>
      Promise.resolve({
        customer_id: customer.id,
        generated_at: '2026-09-09T00:00:00Z',
        method: 'deterministic_graph_projection',
        customer_label: customer.name,
        nodes: [],
        links: [],
        limits: {
          max_per_domain: 8, technology_total: 0, technology_shown: 0,
          use_case_total: 0, use_case_shown: 0, sales_note_total: 0,
          sales_note_shown: 0, dependencies_total: 0, dependencies_shown: 0,
          opportunities_total: 0,
        },
      }),
  };
  const fallback = () => Promise.resolve([]);
  const stub: any = new Proxy({}, {
    get: (_target, prop) => (typeof prop === 'string' && methods[prop] ? methods[prop] : fallback),
  });
  return { apiStub: stub };
});

vi.mock('../src/lib/api', () => ({
  api: apiStub,
  clearAuth: vi.fn(),
  getAuthUsername: () => 'admin',
  getAuthIsAdmin: () => true,
  getAuthSalesRole: () => null,
}));
vi.mock('../src/lib/websocket', () => ({
  ws: { connect: vi.fn(), disconnect: vi.fn(), subscribe: vi.fn() },
}));
vi.mock('../src/components/MobiusGraphCanvas', async () => {
  const React = await import('react');
  return {
    default: React.forwardRef(() => <div data-testid="constellation-canvas-stub" />),
  };
});

afterEach(() => { cleanup(); });

describe('customer workspace title + h1 (bug hunt L-6)', () => {
  it('no selection: h1 "Customers" + "Customers · S-A-I-L"; selecting updates both', async () => {
    render(
      <MemoryRouter initialEntries={['/?view=customers']}>
        <Home />
      </MemoryRouter>,
    );
    // No-selection state: the workspace owns an h1 and a tab title.
    expect(await screen.findByRole('heading', { level: 1, name: 'Customers' }, { timeout: 8000 })).toBeTruthy();
    await waitFor(() => expect(document.title).toBe('Customers · S-A-I-L'));

    // Selecting a customer moves the h1 to the customer name and the title
    // follows the workspace's "<Label> · S-A-I-L" convention.
    const row = await screen.findByRole('button', { name: 'Select customer Energy Test Company' }, { timeout: 8000 });
    fireEvent.click(row);
    await screen.findByRole('heading', { level: 1, name: 'Energy Test Company' }, { timeout: 8000 });
    await waitFor(() => expect(document.title).toBe('Energy Test Company · S-A-I-L'));
  }, 20000);
});
