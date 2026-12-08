/**
 * UX nav fixes (2026-12-08) regression tests — docs/UX_PLAN.md §10.
 *
 *   UX-51  The global Comments view shows a cross-account thread inbox
 *          (picker with customer context + H1) instead of auto-opening the
 *          first accessible use case's thread (UX-25, confirmed three
 *          times and never fixed). Back from an inbox-opened thread
 *          returns to the picker.
 *   UX-52  The standalone use-case detail (?view=detail&uc=N — reached via
 *          Comments "Back to Detail") carries its own document title.
 *   UX-54  The Settings sidebar group lists the page's real tabs
 *          (Appearance / Account / About); the settings-account /
 *          settings-about view aliases route to those tabs.
 *   UX-55  A ?customer_id= deep link that resolves to no loaded row
 *          (member-unowned or nonexistent) renders an explicit
 *          "Customer Not Available" state instead of silently falling
 *          back to the generic "Select a Customer" empty state.
 *
 * RED notes: on the pre-fix code the UX-51 test fails (a thread auto-opens
 * — api.list returns the OTHER customer's use case first, so the wrong
 * thread would render), the UX-52 test fails (the tab keeps the SPA
 * default title), and the UX-55 test fails (the generic empty state
 * renders). UX-54's routing fails the same way (no alias handling).
 *
 * Conventions: repo test pattern (vi.hoisted + vi.mock factory), jsdom,
 * tests/ (excluded from the tsc gate — vitest transforms via esbuild).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Home } from '../src/pages/Home';

beforeEach(() => {
  if (typeof Element !== 'undefined' && !Element.prototype.scrollTo) {
    Element.prototype.scrollTo = function () { return undefined; };
  }
  document.title = 'test baseline';
});

afterEach(() => {
  cleanup();
});

// Two use cases from different customers. api.list returns the OTHER
// customer's first — the pre-fix auto-select (UX-25) landed on that one,
// so every assertion here is a real check, not a tautology.
const { customer, seededUc, otherUc } = vi.hoisted(() => {
  const customer = {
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
  const seededUc = {
    id: 68,
    title: 'Improve operational efficiency',
    description: 'Streamline core operational workflows.',
    customer_id: 7,
    customer_name: 'Energy Test Company',
    department_id: 61,
    department: 'Operations',
    status: 'active',
    goals: ['Improve operational efficiency'],
    challenges: ['Manual hand-offs between teams'],
    pain_points: ['Bottlenecks cascade'],
    impact_category: null,
    impact_description: null,
    estimated_savings: 120000,
    estimated_revenue: 40000,
    timeline_estimate: '2 quarters',
    scores: null,
    overall_score: 72.5,
    scored_at: '2026-08-30T10:00:00Z',
    created_at: '2026-08-29T01:08:50Z',
    updated_at: '2026-08-29T01:08:50Z',
    created_by: 'admin',
    assessment_id: 9,
    assessment_name: 'Energy Test Company — Assessment 1',
  };
  const otherUc = {
    ...seededUc,
    id: 90,
    title: 'Other customer use case',
    customer_id: 3,
    customer_name: 'Acme Corp',
    department: 'Logistics',
    department_id: 12,
    overall_score: 41.0,
  };
  return { customer, seededUc, otherUc };
});

const { apiStub } = vi.hoisted(() => {
  const methods: Record<string, (...args: any[]) => Promise<any>> = {
    listCustomers: () => Promise.resolve([customer]),
    getCustomer: () => Promise.resolve({ ...customer, use_case_count: 1 }),
    getCustomerUseCases: () => Promise.resolve([seededUc]),
    listVerticals: () => Promise.resolve({ verticals: [], departments_by_vertical: {} }),
    listDepartments: () => Promise.resolve([]),
    listAssessments: () => Promise.resolve([]),
    checkAccess: () => Promise.resolve({ has_access: true, permission_level: 'owner' }),
    getNotifications: () => Promise.resolve([]),
    getMyCustomers: () => Promise.resolve([]),
    // FIRST accessible use case is the OTHER customer's — the pre-fix
    // auto-select landed on id 90 ("Other customer use case").
    list: () => Promise.resolve([otherUc, seededUc]),
    get: (id: number) => Promise.resolve(id === 68 ? seededUc : otherUc),
    getComments: () => Promise.resolve([]),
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
  getAuthIsAdmin: () => false,
  getAuthSalesRole: () => null,
}));
vi.mock('../src/lib/websocket', () => ({
  ws: { connect: vi.fn(), disconnect: vi.fn(), subscribe: vi.fn() },
}));

function renderApp(initialEntries: string) {
  return render(
    <MemoryRouter initialEntries={[initialEntries]}>
      <Home />
    </MemoryRouter>,
  );
}

describe('UX-51: global Comments thread inbox', () => {
  it('shows a cross-account picker with customer context — no auto-opened thread', async () => {
    renderApp('/?view=collab-comments');
    // Both accessible use cases are listed, with their customer context.
    const first = await screen.findByRole(
      'button',
      { name: 'Open comments for Other customer use case, Acme Corp' },
      { timeout: 5000 },
    );
    expect(first).toBeTruthy();
    expect(screen.getByRole('button', {
      name: 'Open comments for Improve operational efficiency, Energy Test Company',
    })).toBeTruthy();
    // Pre-fix: api.list[0]'s thread auto-opened. It must NOT render.
    expect(screen.queryByText(/Comments & Collaboration —/)).toBeNull();
    // The page has its H1 (the old view had none).
    expect(screen.getByRole('heading', { level: 1, name: 'Comments' })).toBeTruthy();
  });

  it('opens the PICKED thread and Back returns to the inbox', async () => {
    renderApp('/?view=collab-comments');
    const row = await screen.findByRole(
      'button',
      { name: 'Open comments for Improve operational efficiency, Energy Test Company' },
      { timeout: 5000 },
    );
    fireEvent.click(row);
    // The picked thread (id 68) — not the pre-fix auto-open (id 90).
    await screen.findByText('Comments & Collaboration — Improve operational efficiency', {}, { timeout: 5000 });
    expect(screen.queryByText('Comments & Collaboration — Other customer use case')).toBeNull();
    // The Back control names its real target (inbox, not detail).
    const back = screen.getByRole('button', { name: 'Back to comment inbox' });
    expect(back.textContent).toContain('Back to Comments inbox');
    fireEvent.click(back);
    // Back at the picker; no thread rendered.
    await screen.findByRole('button', {
      name: 'Open comments for Other customer use case, Acme Corp',
    }, { timeout: 5000 });
    expect(screen.queryByText(/Comments & Collaboration —/)).toBeNull();
  });
});

describe('UX-52: standalone use-case detail title', () => {
  it('?view=detail&uc=N sets document.title to the use case title', async () => {
    renderApp('/?view=detail&uc=68');
    await screen.findByRole('heading', { level: 1, name: 'Improve operational efficiency' }, { timeout: 5000 });
    await waitFor(() => {
      expect(document.title).toBe('Improve operational efficiency · S-A-I-L');
    });
  });
});

describe('UX-54: Settings nav completeness', () => {
  it('sidebar Account/About clicks navigate (no URL-safety-net oscillation)', async () => {
    renderApp('/?view=dashboard');
    // Expand the Settings group (collapsed by default).
    fireEvent.click(screen.getByRole('button', { name: 'Expand Settings' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Account' }, { timeout: 5000 }));
    // The unguarded doNav param write left a stale ?view=dashboard for the
    // URL→view safety net to re-apply (the F1 oscillation class), bouncing
    // back to the dashboard; the guard makes the write fire only when the
    // URL view already matches.
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Navigate to Account' }).getAttribute('aria-selected')).toBe('true');
    }, { timeout: 5000 });
    fireEvent.click(screen.getByRole('button', { name: 'About' }));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: 'Navigate to About' }).getAttribute('aria-selected')).toBe('true');
    }, { timeout: 5000 });
  });

  it('?view=settings-account opens the Account tab', async () => {
    renderApp('/?view=settings-account');
    const tab = await screen.findByRole('tab', { name: 'Navigate to Account' }, { timeout: 5000 });
    expect(tab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Navigate to Appearance' }).getAttribute('aria-selected')).toBe('false');
  });

  it('?view=settings-about opens the About tab', async () => {
    renderApp('/?view=settings-about');
    const tab = await screen.findByRole('tab', { name: 'Navigate to About' }, { timeout: 5000 });
    expect(tab.getAttribute('aria-selected')).toBe('true');
  });

  it('an explicit ?settings_tab= still wins over the view alias', async () => {
    renderApp('/?view=settings-account&settings_tab=about');
    const tab = await screen.findByRole('tab', { name: 'Navigate to About' }, { timeout: 5000 });
    expect(tab.getAttribute('aria-selected')).toBe('true');
  });
});

describe('UX-55: unresolvable customer deep link', () => {
  it('renders an explicit Customer Not Available state, dismissible', async () => {
    renderApp('/?view=customers&customer_id=999');
    // Pre-fix: the silent generic fallback rendered instead.
    const heading = await screen.findByRole('heading', { level: 2, name: 'Customer Not Available' }, { timeout: 5000 });
    expect(heading).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 2, name: 'Select a Customer' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Back to customer list' }));
    // Dismissed: the generic empty state returns.
    await screen.findByRole('heading', { level: 2, name: 'Select a Customer' }, { timeout: 5000 });
    expect(screen.queryByRole('heading', { level: 2, name: 'Customer Not Available' })).toBeNull();
  });

  it('a resolvable deep link still opens the customer (no regression)', async () => {
    renderApp('/?view=customers&customer_id=7');
    // The workspace opens for the resolved customer (its name is the h1);
    // the unavailable state must NOT appear.
    await screen.findByRole('heading', { level: 1, name: 'Energy Test Company' }, { timeout: 5000 });
    expect(screen.queryByRole('heading', { level: 2, name: 'Customer Not Available' })).toBeNull();
  });
});