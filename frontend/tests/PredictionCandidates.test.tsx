import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({
  ucs: Array.from({ length: 40 }, (_, i) => ({ id: i + 1, title: `Candidate ${i + 1}`, overall_score: 50, scores: {} })),
}));
vi.mock('../src/lib/useCasesFetch', () => ({ fetchAllUseCases: async () => h.ucs }));
vi.mock('../src/lib/api', () => ({
  api: new Proxy({}, { get: () => async () => [] }),
  getAuthIsAdmin: () => false,
}));
import { AnalyticsDashboard } from '../src/components/AnalyticsDashboard';
afterEach(cleanup);

it('EN8: every scored candidate is reachable via paging and search, with selected counts', async () => {
  render(<AnalyticsDashboard embedded selectedCustomerId={1} section="predictions" />);
  await screen.findByText('Candidate 1');
  expect(screen.queryByText('Candidate 16')).toBeNull();
  expect(screen.getByText(/Showing 15 of 40/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Load more use cases' }));
  expect(screen.getByText('Candidate 30')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Search scored use cases'), { target: { value: 'Candidate 38' } });
  fireEvent.click(screen.getByRole('checkbox', { name: /Candidate 38/ }));
  expect(screen.getByText(/1 selected/)).toBeTruthy();
  expect(screen.queryByText('Candidate 1')).toBeNull();
});
