/**
 * admin deep links render a fail-closed denied state
 * for non-admins instead of controls that 403 on click.
 *
 *  - `?view=admin*` (AdminPage) and `?view=admin-integrations`
 *    (IntegrationSettings) render "Administrator access required" for
 *    non-admins; admins see the real pages.
 *  - `?view=customer-create` renders the denied state for auditor/ps_admin
 *    only (UX-56): every other non-admin identity gets the prospect form
 *    (POST /api/customers/ accepts any active account; a non-admin's
 *    creation enters the ownership-review queue).
 *  - The sidebar hides the create entry for auditor/ps_admin and labels
 *    it "New Prospect" for the identities that may create.
 *
 * Conventions: repo test pattern (vi.hoisted + vi.mock factory), jsdom.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';

const { authState, apiStub } = vi.hoisted(() => {
  const authState = { isAdmin: false, salesRole: null as string | null, role: 'user' as string };
  const apiMethods: Record<string, (...a: any[]) => Promise<unknown>> = {
    getCustomersStats: () => Promise.resolve({
      total_customers: 0, total_use_cases: 0, total_scored: 0, average_score: 0,
      total_savings: 0, total_revenue: 0, total_impact: 0, customers: [],
    }),
    getPortfolioAccountImpact: () => Promise.resolve({
      customer_count: 0, as_of: null, calculation_version: 'account-impact/2',
      coverage: 'no_data', scope: 'All authorized customers',
      total_impact: null, rollup: { quantified: 0, partial: 0, not_quantified: 0 }, customers: [],
    }),
    getMyCustomers: () => Promise.resolve([]),
    listCustomers: () => Promise.resolve([]),
    getGlobalAdminStats: () => Promise.resolve({ total_customers: 0, total_users: 0, customers: [] }),
    listAllThirdPartyServices: () => Promise.resolve([]),
    listPendingUsers: () => Promise.resolve([]),
    listAllUsers: () => Promise.resolve([]),
    listVerticals: () => Promise.resolve({ verticals: [], departments_by_vertical: {} }),
  };
  const apiStub = new Proxy({}, {
    get: (_t, p) => (typeof p === 'string' && apiMethods[p] ? apiMethods[p] : () => Promise.resolve([])),
  });
  return { authState, apiStub };
});

vi.mock('../src/lib/api', () => ({
  api: apiStub,
  getAuthToken: () => 'test-token',
  clearAuth: () => undefined,
  getAuthUsername: () => 'tester',
  getAuthIsAdmin: () => authState.isAdmin,
  getAuthSalesRole: () => authState.salesRole,
  getAuthRole: () => authState.role,
}));
vi.mock('../src/lib/auth', async (orig) => ({
  ...(await orig<object>()),
  fetchCurrentUser: () => Promise.resolve(true),
  isAuthenticated: () => true,
  // Home reads the effective role from lib/auth — the gate tests drive it.
  getAuthRole: () => authState.role,
}));
vi.mock('../src/lib/websocket', () => ({
  ws: { subscribe: () => null, connect: () => undefined, disconnect: () => undefined },
}));
vi.mock('../src/components/AppHealthCard', () => ({ AppHealthCard: () => null }));
vi.mock('../src/components/AdminConsole', () => ({ AdminConsole: () => null }));

import { App } from '../src/App';
import { Sidebar } from '../src/components/Sidebar';

const sidebarProps = {
  activeView: 'customers',
  onNavigate: () => undefined,
  username: 'tester',
  onLogout: () => undefined,
  isCollapsed: false,
  onToggle: () => undefined,
};

function renderAt(view: string) {
  window.history.replaceState({}, '', `/?view=${view}`);
  return render(<App />);
}

afterEach(() => {
  cleanup();
  window.history.replaceState({}, '', '/');
});

// jsdom does not implement Element.scrollTo — the app's scroll-restore
// effect calls it on mount; real browsers have it.
beforeEach(() => {
  HTMLElement.prototype.scrollTo = vi.fn();
});

describe('admin deep links fail closed for non-admins', () => {
  it('non-admin ?view=admin-users -> denied state, no Administration', async () => {
    authState.isAdmin = false;
    renderAt('admin-users');
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('Administrator access required')).toBeTruthy();
    expect(screen.queryByText('Administration')).toBeNull();
    // UX-47: the Scoring governance tab lives inside the admin page only.
    expect(screen.queryByRole('tab', { name: 'Navigate to Scoring' })).toBeNull();
    expect(screen.queryByText('Scoring dimensions')).toBeNull();
  });

  it('non-admin ?view=admin-integrations -> denied state, no settings form', async () => {
    authState.isAdmin = false;
    renderAt('admin-integrations');
    expect(await screen.findByText('Administrator access required')).toBeTruthy();
    expect(screen.queryByText('Administration')).toBeNull();
  });

  it('auditor ?view=customer-create -> denied state, no create form (UX-56)', async () => {
    authState.isAdmin = false;
    authState.role = 'auditor';
    try {
      renderAt('customer-create');
      expect(await screen.findByText('Administrator access required')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Create customer' })).toBeNull();
    } finally {
      authState.role = 'user';
    }
  });

  it('member ?view=customer-create -> prospect form with the review note (UX-56)', async () => {
    authState.isAdmin = false; // role stays 'user' — the default
    renderAt('customer-create');
    // Full <App /> path: the first customer-view mount in this file pays
    // the lazy CustomerDashboard chunk + boot screen on slow hosts.
    expect(await screen.findByRole('heading', { name: 'New Prospect' }, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByTestId('prospect-review-note').textContent).toContain('administrator reviews new prospects');
    expect(screen.getByRole('button', { name: 'Create customer' })).toBeTruthy();
    expect(screen.queryByText('Administrator access required')).toBeNull();
  });

  it('sales manager ?view=customer-create -> prospect form with the review note', async () => {
    authState.isAdmin = false;
    authState.salesRole = 'sales_manager';
    try {
      renderAt('customer-create');
      // Full <App /> path: the first customer-view mount in this file pays
      // the lazy CustomerDashboard chunk + boot screen on slow hosts.
      expect(await screen.findByRole('heading', { name: 'New Prospect' }, { timeout: 5000 })).toBeTruthy();
      expect(screen.getByTestId('prospect-review-note').textContent).toContain('administrator reviews new prospects');
      expect(screen.getByRole('button', { name: 'Create customer' })).toBeTruthy();
      expect(screen.queryByText('Administrator access required')).toBeNull();
    } finally {
      authState.salesRole = null;
    }
  });

  it('admin ?view=admin-users -> the real Administration page renders', async () => {
    authState.isAdmin = true;
    renderAt('admin-users');
    expect(await screen.findByText('Administration')).toBeTruthy();
    expect(screen.queryByText('Administrator access required')).toBeNull();
  });

  it('denied state offers a back-to-dashboard action', async () => {
    authState.isAdmin = false;
    renderAt('admin-users');
    expect(await screen.findByRole('button', { name: 'Back to dashboard' })).toBeTruthy();
  });
});

describe('sidebar hides the admin-only New Customer entry', () => {
  it('non-admin: My Customers visible, New Customer hidden', () => {
    const { container } = render(
      <Sidebar {...sidebarProps} is_admin={false} userRole="rep" />
    );
    const nav = container.querySelector('nav');
    expect(nav).toBeTruthy();
    const navArea = within(nav as HTMLElement);
    expect(navArea.getAllByText('My Customers').length).toBeGreaterThan(0);
    expect(navArea.queryByText('New Customer')).toBeNull();
  });

  it('sales manager: the create entry is labelled New Prospect', () => {
    const { container } = render(
      <Sidebar {...sidebarProps} is_admin={false} userRole="user" canCreateProspects />
    );
    const navArea = within(container.querySelector('nav') as HTMLElement);
    expect(navArea.getByText('New Prospect')).toBeTruthy();
    expect(navArea.queryByText('New Customer')).toBeNull();
  });

  it('admin: both entries visible', () => {
    const { container } = render(
      <Sidebar {...sidebarProps} is_admin={true} userRole="user" />
    );
    const nav = container.querySelector('nav');
    expect(nav).toBeTruthy();
    const navArea = within(nav as HTMLElement);
    expect(navArea.getAllByText('My Customers').length).toBeGreaterThan(0);
    expect(navArea.getByText('New Customer')).toBeTruthy();
  });
});
