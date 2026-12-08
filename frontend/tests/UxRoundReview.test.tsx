/**
 * UX-58 regression tests — assessment round row action + Use Cases round
 * filter.
 *
 *  - Every round row (active AND archived) carries a "Review round"
 *    overflow action: it opens the Use Cases area filtered to that round.
 *  - The Use Cases area shows a round filter once a customer has more
 *    than one round ("All rounds" + each round name); the header count
 *    reflects the visible set; an empty filtered round gets its own empty
 *    state with "Show all rounds".
 *  - The active-round card's "Continue reviewing use cases" scopes to the
 *    active round; the generic "Review customer use cases" link clears the
 *    filter; switching customers resets it.
 *
 * RED notes: on the pre-fix code the round rows had no "Review round"
 * item at all (archived rounds had NO overflow), and the Use Cases area
 * had no filter select — every assertion here fails on the old build.
 *
 * Conventions: repo test pattern (vi.hoisted + vi.mock factory), jsdom;
 * harness mirrors AssessmentType.test.tsx.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { state } = vi.hoisted(() => {
  const state: {
    assessments: Array<Record<string, unknown>>;
    useCases: Array<Record<string, unknown>>;
  } = { assessments: [], useCases: [] };
  return { state };
});

vi.mock('../src/lib/scoringApi', () => ({ scoringApi: { getHistory: async () => [], approve: async () => ({}), reject: async () => ({}) } }));

vi.mock('../src/lib/api', () => ({
  api: new Proxy({}, {
    get: (_t, prop) => {
      switch (prop) {
        case 'getWorkspaceActions': return async (id: number) => ({ customer_id: id, capabilities: { use_case: true, assessment: true }, assignees: [] });
        case 'checkAccess': return async () => ({ has_access: true, permission_level: 'owner' });
        case 'getCustomer': return async (name: string) => ({ id: name === 'Acme' ? 1 : 2, name, departments: [] });
        case 'listCustomers': return async () => [{ id: 1, name: 'Acme' }, { id: 2, name: 'Other' }];
        case 'listVerticals': return async () => ({ verticals: [], departments_by_vertical: {} });
        case 'listAssessments': return async () => state.assessments;
        case 'getCustomerUseCases': return async () => state.useCases;
        case 'list': return async () => state.useCases;
        default: return async () => [];
      }
    },
  }),
  getAuthIsAdmin: () => false,
  getAuthSalesRole: () => null,
  getAuthUsername: () => 'owner',
  clearAuth: vi.fn(),
}));
vi.mock('../src/lib/websocket', () => ({ ws: { connect: vi.fn(), disconnect: vi.fn(), subscribe: () => vi.fn() } }));
vi.mock('../src/components/CustomerHeader', () => ({ CustomerHeader: (props: any) => <h1>{props.name}</h1> }));
vi.mock('../src/components/AccountOverview', () => ({ AccountOverview: () => null, IntelligencePanels: () => null }));

import { CustomerDashboard } from '../src/pages/CustomerDashboard';

beforeAll(() => {
  if (typeof Element !== 'undefined' && !Element.prototype.scrollTo) {
    Element.prototype.scrollTo = function () { return undefined; };
  }
});

afterEach(() => {
  cleanup();
  state.assessments = [];
  state.useCases = [];
});

const round = (over: Record<string, unknown>) => ({
  id: 1, customer_id: 1, name: 'Round', status: 'active', created_by: 'owner',
  created_at: '2026-10-01T00:00:00Z', archived_at: null, use_case_count: 0,
  assessment_type: 'ai', purpose: null, ...over,
});
const makeUseCase = (over: Record<string, unknown>) => ({
  id: 10, title: 'UC', description: '', customer_id: 1, customer_name: 'Acme',
  department: null, status: 'draft', goals: [], challenges: [], pain_points: [],
  scores: null, overall_score: null, scored_at: null,
  created_at: '2026-10-01T00:00:00Z', updated_at: '2026-10-01T00:00:00Z', ...over,
});

const ACTIVE = round({ id: 1, name: 'Q3 AI', status: 'active' });
const ARCHIVED = round({ id: 2, name: 'Legacy Discovery', status: 'archived', assessment_type: 'generic' });
const UC_ONE = makeUseCase({ id: 10, title: 'Round One UC', assessment_id: 1 });
const UC_TWO = makeUseCase({ id: 11, title: 'Round Two UC', assessment_id: 2 });

const tab = (label: string) => screen.getByRole('tab', { name: `Navigate to ${label}` });

async function openCustomer(customerName = 'Acme') {
  render(<MemoryRouter><CustomerDashboard onNavigate={vi.fn()} selectedCustomerName={customerName} /></MemoryRouter>);
  await screen.findByRole('heading', { name: customerName });
  fireEvent.click(tab('Value'));
}

async function openAssessments() {
  await openCustomer();
  fireEvent.click(tab('Assessments'));
}

async function openUseCases() {
  await openCustomer();
  fireEvent.click(tab('Use Cases'));
}

/** Open a round row's overflow menu and click the named item. The round
 *  rows load async, so the trigger is awaited. */
async function roundAction(roundName: string, itemLabel: string) {
  fireEvent.click(await screen.findByLabelText(`Actions for round ${roundName}`));
  fireEvent.click(await screen.findByRole('menuitem', { name: itemLabel }));
}

describe('UX-58: round rows carry a Review round action', () => {
  it('active round: Review round opens the Use Cases area filtered to that round', async () => {
    state.assessments = [ACTIVE, ARCHIVED];
    state.useCases = [UC_ONE, UC_TWO];
    await openAssessments();
    await roundAction('Q3 AI', 'Review round');
    // The Use Cases area is scoped to round 1: one visible of two, and
    // the filter select names the round.
    expect(await screen.findByRole('heading', { name: /Use Cases \(1 of 2\)/ })).toBeTruthy();
    expect(screen.getByText('Round One UC')).toBeTruthy();
    expect(screen.queryByText('Round Two UC')).toBeNull();
    const filter = screen.getByLabelText('Filter use cases by round') as HTMLSelectElement;
    expect(filter.value).toBe('1');
    expect(filter.selectedOptions[0].textContent).toBe('Q3 AI');
  });

  it('archived round: Review round exists, Archive does not', async () => {
    state.assessments = [ACTIVE, ARCHIVED];
    state.useCases = [UC_ONE, UC_TWO];
    await openAssessments();
    // The archived round's menu has Review round only.
    fireEvent.click(await screen.findByLabelText('Actions for round Legacy Discovery'));
    expect(await screen.findByRole('menuitem', { name: 'Review round' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Archive round' })).toBeNull();
    // Toggle it closed (the menu's outside-close listens for mousedown,
    // which fireEvent.click does not dispatch), then open the active one.
    fireEvent.click(screen.getByLabelText('Actions for round Legacy Discovery'));
    fireEvent.click(screen.getByLabelText('Actions for round Q3 AI'));
    expect(await screen.findByRole('menuitem', { name: 'Review round' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Archive round' })).toBeTruthy();
  });

  it('the active-round card scopes "Continue reviewing use cases" to the active round', async () => {
    state.assessments = [ACTIVE, ARCHIVED];
    state.useCases = [UC_ONE, UC_TWO];
    await openAssessments();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue reviewing use cases' }));
    expect(await screen.findByRole('heading', { name: /Use Cases \(1 of 2\)/ })).toBeTruthy();
    expect(screen.getByText('Round One UC')).toBeTruthy();
  });
});

describe('UX-58: Use Cases round filter', () => {
  it('switching rounds and back to All rounds updates the table', async () => {
    state.assessments = [ACTIVE, ARCHIVED];
    state.useCases = [UC_ONE, UC_TWO];
    await openUseCases();
    const filter = screen.getByLabelText('Filter use cases by round') as HTMLSelectElement;
    expect(filter.value).toBe('all');
    expect(screen.getByText('Round One UC')).toBeTruthy();
    expect(screen.getByText('Round Two UC')).toBeTruthy();
    fireEvent.change(filter, { target: { value: '2' } });
    expect(await screen.findByRole('heading', { name: /Use Cases \(1 of 2\)/ })).toBeTruthy();
    expect(screen.getByText('Round Two UC')).toBeTruthy();
    expect(screen.queryByText('Round One UC')).toBeNull();
    fireEvent.change(filter, { target: { value: 'all' } });
    await waitFor(() => expect(screen.getByRole('heading', { name: /Use Cases \(2\)/ })).toBeTruthy());
    expect(screen.getByText('Round One UC')).toBeTruthy();
    expect(screen.getByText('Round Two UC')).toBeTruthy();
  });

  it('a single-round customer sees no filter', async () => {
    state.assessments = [ACTIVE];
    state.useCases = [UC_ONE];
    await openUseCases();
    expect(screen.queryByLabelText('Filter use cases by round')).toBeNull();
    expect(screen.getByRole('heading', { name: /Use Cases \(1\)/ })).toBeTruthy();
  });

  it('an empty filtered round gets its own empty state with Show all rounds', async () => {
    state.assessments = [ACTIVE, ARCHIVED];
    state.useCases = [UC_ONE]; // round 2 holds none
    await openAssessments();
    await roundAction('Legacy Discovery', 'Review round');
    // EmptyState renders its title as a div (the codebase pattern), so the
    // probe is text-based.
    expect(await screen.findByText('No use cases in Legacy Discovery')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all rounds' }));
    expect(await screen.findByRole('heading', { name: /Use Cases \(1\)/ })).toBeTruthy();
    expect(screen.getByText('Round One UC')).toBeTruthy();
  });

  it('the generic "Review customer use cases" link clears the filter', async () => {
    state.assessments = [ACTIVE, ARCHIVED];
    state.useCases = [UC_ONE, UC_TWO];
    await openAssessments();
    await roundAction('Q3 AI', 'Review round');
    expect(await screen.findByRole('heading', { name: /Use Cases \(1 of 2\)/ })).toBeTruthy();
    // Back to the rounds area, then the generic link.
    fireEvent.click(tab('Assessments'));
    fireEvent.click(await screen.findByRole('button', { name: /Review customer use cases/ }));
    expect(await screen.findByRole('heading', { name: /Use Cases \(2\)/ })).toBeTruthy();
    const filter = screen.getByLabelText('Filter use cases by round') as HTMLSelectElement;
    expect(filter.value).toBe('all');
  });

  it('switching customers resets the filter', async () => {
    state.assessments = [ACTIVE, ARCHIVED];
    state.useCases = [UC_ONE, UC_TWO];
    // ONE instance, switched in-place: the id-keyed effect must reset the
    // filter (a fresh mount would prove nothing — state would be new
    // anyway).
    const ui = render(<MemoryRouter><CustomerDashboard onNavigate={vi.fn()} selectedCustomerName="Acme" /></MemoryRouter>);
    await screen.findByRole('heading', { name: 'Acme' });
    fireEvent.click(tab('Value'));
    fireEvent.click(tab('Assessments'));
    await roundAction('Q3 AI', 'Review round');
    expect(await screen.findByRole('heading', { name: /Use Cases \(1 of 2\)/ })).toBeTruthy();
    ui.rerender(<MemoryRouter><CustomerDashboard onNavigate={vi.fn()} selectedCustomerName="Other" /></MemoryRouter>);
    await screen.findByRole('heading', { name: 'Other' });
    fireEvent.click(tab('Use Cases'));
    // Filter reset → the full list, select back on All rounds.
    await waitFor(() => expect(screen.getByRole('heading', { name: /Use Cases \(2\)/ })).toBeTruthy());
    const filter = screen.getByLabelText('Filter use cases by round') as HTMLSelectElement;
    expect(filter.value).toBe('all');
  });
});