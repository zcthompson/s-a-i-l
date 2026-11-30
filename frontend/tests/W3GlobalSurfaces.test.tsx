// W3 (states & a11y) — global surfaces: boot screen, dirty-settings guard,
// one money formatter, neutral KPI/action styling, impact Retry, tab
// semantics and contained admin-table scroll. Synthetic data only.
import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, act, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useEffect } from 'react';

const h = vi.hoisted(() => {
  const state = {
    impact: null as any,
    impactFn: (() => Promise.resolve(null)) as (...a: unknown[]) => Promise<unknown>,
    admin: false,
    appearance: null as null | { promise: Promise<void>; resolve: () => void },
  };
  const methods: Record<string, (...a: any[]) => Promise<unknown>> = {
    getCustomersStats: () => Promise.resolve({
      total_customers: state.impact?.customers.length ?? 0,
      customers: (state.impact?.customers ?? []).map((c: any) => ({ customer_id: c.customer_id, customer_name: c.customer_name, user_count: 1 })),
    }),
    getPortfolioAccountImpact: (...a: unknown[]) => state.impactFn(...a),
    listCustomers: () => Promise.resolve([]),
    listUsers: () => Promise.resolve([]),
    listPendingUsers: () => Promise.resolve([]),
    aggregateStats: () => Promise.resolve({ total_use_cases: 0, average_score: 0, by_department: {}, by_status: {}, impact_summary: {}, top_use_cases: [] }),
  };
  const api: any = new Proxy({}, { get: (_t, p) => (typeof p === 'string' && methods[p] ? methods[p] : () => Promise.resolve([])) });
  return { state, api };
});

vi.mock('../src/lib/api', () => ({
  api: h.api,
  clearAuth: vi.fn(),
  getAuthToken: () => 'synthetic-token',
  getAuthUsername: () => 'tester',
  getAuthIsAdmin: () => h.state.admin,
  getAuthSalesRole: () => null,
}));
vi.mock('../src/lib/websocket', () => ({ ws: { connect: vi.fn(), disconnect: vi.fn(), subscribe: vi.fn() } }));
vi.mock('../src/lib/accountAppearance', () => ({
  synchronizeAppearance: () => h.state.appearance?.promise ?? Promise.resolve(),
  needsAccountAppearanceSave: () => false,
  saveAccountAppearance: () => Promise.resolve(),
}));
vi.mock('../src/lib/auth', async (orig) => ({ ...(await orig<object>()), fetchCurrentUser: () => Promise.resolve(true), isAuthenticated: () => true }));
vi.mock('../src/components/AdminConsole', () => ({ AdminConsole: () => null }));
vi.mock('../src/components/AppHealthCard', () => ({ AppHealthCard: () => null }));
vi.mock('../src/components/MyTasksBlock', () => ({ MyTasksBlock: () => null }));
vi.mock('../src/components/MyWorkBlock', () => ({ MyWorkBlock: () => null }));
vi.mock('../src/components/MyTeamBlock', () => ({ MyTeamBlock: () => null }));
// The real settings form is covered elsewhere; this stub reports a dirty draft.
vi.mock('../src/components/IntegrationSettings', () => {
  function DirtySettingsStub({ onDirtyChange }: { onDirtyChange?: (dirty: boolean) => void }) {
    useEffect(() => { onDirtyChange?.(true); }, [onDirtyChange]);
    return <p>Synthetic settings form</p>;
  }
  return { default: DirtySettingsStub };
});

import { App, BootScreen } from '../src/App';
import { Home } from '../src/pages/Home';
import { HomeDashboard } from '../src/pages/HomeDashboard';
import { AdminPage, TableScrollFrame } from '../src/pages/AdminPage';
import { formatImpact, CURRENCY_NOT_RECORDED_NOTE } from '../src/lib/accountImpact';

beforeAll(() => {
  if (!Element.prototype.scrollTo) Element.prototype.scrollTo = function () { return undefined; };
});
afterEach(() => {
  cleanup();
  h.state.impact = null;
  h.state.impactFn = () => Promise.resolve(null);
  h.state.admin = false;
  h.state.appearance = null;
});

const impact = (currency: string | null) => ({
  customer_count: 2, as_of: '2026-11-01T00:00:00Z', calculation_version: 'v1', coverage: 'quantified',
  total_impact: { value: 29100000, perspective: 'customer_benefit', realization_basis: 'estimated', currency },
  rollup: { quantified: 2, partial: 0, not_quantified: 0 },
  customers: [
    { customer_id: 1, customer_name: 'Alpha Synthetic', coverage: 'quantified', total_impact: 5450000 },
    { customer_id: 2, customer_name: 'Beta Synthetic', coverage: 'quantified', total_impact: 23650000 },
  ],
});

describe('C1 boot screen', () => {
  it('shows the branded boot while appearance syncs, then the shell', async () => {
    let resolve!: () => void;
    const promise = new Promise<void>(r => { resolve = r; });
    h.state.appearance = { promise, resolve };
    render(<App />);
    const boot = screen.getByTestId('boot-screen');
    expect(boot.getAttribute('role')).toBe('status');
    expect(within(boot).getByText('S-A-I-L')).toBeTruthy();
    expect(screen.queryByText('Loading appearance…')).toBeNull();
    await act(async () => { resolve(); await promise; });
    await waitFor(() => expect(screen.queryByTestId('boot-screen')).toBeNull());
    expect(document.querySelector('main')).toBeTruthy();
  });

  it('renders a static spinner under reduced motion', () => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false })) as any;
    try {
      render(<BootScreen />);
      const spinner = screen.getByTestId('boot-spinner');
      expect(spinner.getAttribute('data-motion')).toBe('static');
      expect(spinner.style.animation).toBe('none');
    } finally {
      window.matchMedia = original;
    }
  });
});

describe('C2/C8 Home dirty-settings guard', () => {
  it('Stay keeps the settings view; Discard proceeds to the target', async () => {
    h.state.admin = true;
    render(<MemoryRouter initialEntries={['/?view=admin-integrations']}><Home /></MemoryRouter>);
    await screen.findByText('Synthetic settings form');
    fireEvent.click(screen.getAllByRole('button', { name: 'Dashboard' })[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Discard unsaved application settings changes?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stay' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Synthetic settings form')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Dashboard' })[0]);
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(screen.queryByText('Synthetic settings form')).toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('C4 one money formatter', () => {
  it('formatImpact can drop the per-value currency suffix without changing existing callers', () => {
    expect(formatImpact(1500)).toBe('1,500 (currency not recorded)');
    expect(formatImpact(1500, undefined, null, { currencyNote: false })).toBe('1,500');
    expect(formatImpact(1500, 'partial', 'USD', { currencyNote: false })).toBe('$1,500 (partial)');
  });

  it('unrecorded currency: rows and KPI share the format and the note appears once', async () => {
    h.state.impact = impact(null);
    h.state.impactFn = () => Promise.resolve(h.state.impact);
    render(<MemoryRouter><HomeDashboard onNavigate={() => undefined} /></MemoryRouter>);
    expect(await screen.findByText('29,100,000')).toBeTruthy();
    expect(screen.getByText('5,450,000')).toBeTruthy();
    expect(screen.queryAllByText(/\(currency not recorded\)/)).toHaveLength(0);
    expect(screen.getAllByText(CURRENCY_NOT_RECORDED_NOTE)).toHaveLength(1);
  });

  it('recorded currency: rows use the portfolio currency and no note renders', async () => {
    h.state.impact = impact('USD');
    h.state.impactFn = () => Promise.resolve(h.state.impact);
    render(<MemoryRouter><HomeDashboard onNavigate={() => undefined} /></MemoryRouter>);
    expect(await screen.findByText('$29,100,000')).toBeTruthy();
    expect(screen.getByText('$5,450,000')).toBeTruthy();
    expect(screen.queryByText(CURRENCY_NOT_RECORDED_NOTE)).toBeNull();
  });
});

describe('C5 decorative status colors', () => {
  it('Export PDF is a brand action and KPI cards are neutral surfaces', async () => {
    h.state.impact = impact('USD');
    h.state.impactFn = () => Promise.resolve(h.state.impact);
    render(<MemoryRouter><HomeDashboard onNavigate={() => undefined} /></MemoryRouter>);
    await screen.findByText('$29,100,000');
    const exportBtn = screen.getByRole('button', { name: 'Go to Export PDF' });
    expect(exportBtn.getAttribute('style')).not.toContain('--status-negative');
    expect(exportBtn.getAttribute('style')).toContain('--brand-500');
    const cards = document.querySelectorAll<HTMLElement>('[data-ui="kpi-card"]');
    expect(cards.length).toBe(3);
    cards.forEach(card => {
      expect(card.style.background).toBe('var(--surface-card)');
      expect(card.getAttribute('style')).not.toContain('gradient');
    });
    const amount = screen.getByText('$5,450,000');
    expect(amount.closest('td')?.getAttribute('style')).toContain('var(--text-primary)');
  });
});

describe('C3 impact fallback retry', () => {
  it('offers Retry that refetches in place (no reload)', async () => {
    h.state.impact = impact('USD');
    const fn = vi.fn().mockResolvedValueOnce(null).mockResolvedValue(h.state.impact);
    h.state.impactFn = fn;
    render(<MemoryRouter><HomeDashboard onNavigate={() => undefined} /></MemoryRouter>);
    const fallback = await screen.findByTestId('impact-fallback');
    expect(fallback.textContent).not.toMatch(/refresh the page/i);
    fireEvent.click(within(fallback).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByTestId('impact-fallback')).toBeNull());
    expect(fn).toHaveBeenCalledTimes(2);
    expect(screen.getByText('$29,100,000')).toBeTruthy();
  });
});

describe('C6 AdminPage tabs', () => {
  it('exposes tab semantics and drives the parent view', async () => {
    const onNavigate = vi.fn();
    render(<AdminPage activeView="pending" onNavigate={onNavigate} />);
    expect(screen.getByRole('tablist', { name: 'User administration views' })).toBeTruthy();
    const pending = screen.getByRole('tab', { name: /Pending Approvals/ });
    expect(pending.getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: /All Users/ }));
    expect(onNavigate).toHaveBeenCalledWith('admin-users');
    fireEvent.click(pending);
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });
});

describe('C7 contained admin-table scroll', () => {
  it('scrolls inside its own container with an edge fade, not the page', () => {
    render(<div style={{ width: 320 }}><TableScrollFrame label="Synthetic users"><table style={{ minWidth: '1130px' }}><tbody><tr><td>row</td></tr></tbody></table></TableScrollFrame></div>);
    const scroller = screen.getByRole('region', { name: 'Synthetic users' });
    // jsdom has no layout: simulate a narrow container with a wide table.
    Object.defineProperty(scroller, 'scrollWidth', { configurable: true, value: 1130 });
    Object.defineProperty(scroller, 'clientWidth', { configurable: true, value: 320 });
    fireEvent.scroll(scroller);
    expect(scroller.style.overflowX).toBe('auto');
    expect(['0', '0px']).toContain(scroller.style.minWidth);
    expect(scroller.scrollWidth).toBeGreaterThan(scroller.clientWidth);
    expect(document.querySelector('[data-ui="admin-table-fade-end"]')).toBeTruthy();
    expect(document.querySelector('[data-ui="admin-table-fade-start"]')).toBeNull();
    expect((scroller.closest('[data-ui="admin-table-frame"]') as HTMLElement).style.maxWidth).toBe('100%');
  });
});
