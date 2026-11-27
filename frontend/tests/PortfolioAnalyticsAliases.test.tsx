import { it, expect, vi, afterEach, beforeAll } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { Home } from '../src/pages/Home';

beforeAll(() => {
  if (typeof Element !== 'undefined' && !Element.prototype.scrollTo) {
    Element.prototype.scrollTo = function () { return undefined; };
  }
});

const UC = {
  id: 42,
  title: 'Deep-linked use case',
  description: '',
  customer_id: 1,
  customer_name: 'Synthetic account',
  department: 'Eng',
  status: 'active',
  goals: [],
  challenges: [],
  pain_points: [],
  overall_score: 55.0,
  created_at: '2026-09-01T00:00:00Z',
  updated_at: '2026-09-01T00:00:00Z',
};

const { apiStub } = vi.hoisted(() => {
  const stub: any = {
    get: vi.fn(async (id: number) => (id === 42 ? UC : Promise.reject(new Error('404')))),
  };
  // Every other api method → resolve [] (Home's mount effects are tolerant).
  const proxy: any = new Proxy({}, {
    get: (_t, prop) => {
      if (typeof prop === 'string' && prop in stub) return stub[prop];
      return () => Promise.resolve([]);
    },
  });
  return { apiStub: proxy };
});

vi.mock('../src/lib/api', () => ({
  api: apiStub,
  clearAuth: vi.fn(),
  getAuthUsername: () => 'tester',
  getAuthIsAdmin: () => false,
  getAuthSalesRole: () => null,
}));
vi.mock('../src/lib/websocket', () => ({
  ws: { connect: vi.fn(), disconnect: vi.fn(), subscribe: vi.fn() },
}));

afterEach(cleanup);



function UrlProbe() { return <span data-testid="url">{useLocation().search}</span>; }

it.each([
  ['export-excel', 'export', 'Export'],
  ['assessment-bulk', 'assessment-list', 'My Assessments'],
  ['assessment-templates', 'assessment-list', 'My Assessments'],
  ['scoring-history', 'detail', 'Deep-linked use case'],
])('rewrites legacy %s to %s and renders its destination', async (legacy, target, heading) => {
  render(<MemoryRouter initialEntries={[`/?view=${legacy}&uc=42`]}><Home /><UrlProbe /></MemoryRouter>);
  await screen.findByRole('heading', { level: 1, name: heading }, { timeout: 10000 });
  await waitFor(() => {
    const params = new URLSearchParams(screen.getByTestId('url').textContent ?? '');
    expect(params.get('view')).toBe(target);
    if (target === 'detail') expect(params.get('uc')).toBe('42');
  });
}, 15000);
