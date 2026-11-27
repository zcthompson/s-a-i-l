/** UX-23 (shell half): no view-label heading in the shell bar; inline Home branches render exactly one h1 and set document.title. */
import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Home } from '../src/pages/Home';

beforeAll(() => {
  if (typeof Element !== 'undefined' && !Element.prototype.scrollTo) {
    Element.prototype.scrollTo = function () { return undefined; };
  }
});

vi.mock('../src/lib/api', () => ({
  api: new Proxy({}, { get: () => () => Promise.resolve([]) }),
  clearAuth: vi.fn(),
  getAuthUsername: () => 'synthetic-user',
  getAuthIsAdmin: () => false,
  getAuthSalesRole: () => null,
}));
vi.mock('../src/lib/websocket', () => ({
  ws: { connect: vi.fn(), disconnect: vi.fn(), subscribe: vi.fn(() => vi.fn()) },
}));

afterEach(() => cleanup());

describe('Home shell headings', () => {
  it('non-admin admin deep link: one h1 (the view label), no shell h2, document.title set', async () => {
    render(<MemoryRouter initialEntries={['/?view=admin-integrations']}><Home /></MemoryRouter>);
    await screen.findByText('Administrator access required');
    const h1s = screen.getAllByRole('heading', { level: 1 });
    expect(h1s).toHaveLength(1);
    const label = document.querySelector('main > header')!.getAttribute('data-view-label')!;
    expect(h1s[0].textContent).toBe(label);
    expect(document.querySelector('main > header h2')).toBeNull();
    expect(document.title).toBe(`${label} · S-A-I-L`);
    // The bar itself keeps the hamburger and the bell.
    expect(document.getElementById('mobile-nav-toggle')).not.toBeNull();
  });

  it('unknown view fallback renders exactly one h1', async () => {
    render(<MemoryRouter initialEntries={['/?view=no-such-view']}><Home /></MemoryRouter>);
    await screen.findByText('Select a section from the sidebar');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});
