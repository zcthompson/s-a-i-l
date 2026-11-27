/** UX-28b: leaving the global templates page keeps the other URL params. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { TemplatesPage } from '../src/pages/TemplatesPage';

vi.mock('../src/lib/api', () => ({
  api: new Proxy({}, { get: (_t, prop) => () => Promise.resolve(prop === 'listVerticals' ? { verticals: [], departments_by_vertical: {} } : []) }),
}));

vi.mock('../src/lib/templates', () => ({
  loadTemplates: () => Promise.resolve([{ id: 'tpl-1', name: 'Synthetic Template', description: 'Fictional', department: 'Operations', goals: [], challenges: [] }]),
}));

afterEach(() => cleanup());

function Probe() {
  return <span data-testid="loc">{useLocation().search}</span>;
}

describe('TemplatesPage navigation keeps params', () => {
  it('Cancel sets view=assessment-list and preserves customer, uc and filters', async () => {
    render(<MemoryRouter initialEntries={['/?view=assessment-templates&customer_id=3&uc=42&status=draft']}><TemplatesPage /><Probe /></MemoryRouter>);
    fireEvent.click((await screen.findAllByRole('button', { name: /^Select template / }))[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      const params = new URLSearchParams(screen.getByTestId('loc').textContent!);
      expect(params.get('view')).toBe('assessment-list');
      expect(params.get('customer_id')).toBe('3');
      expect(params.get('uc')).toBe('42');
      expect(params.get('status')).toBe('draft');
    });
  });
});
