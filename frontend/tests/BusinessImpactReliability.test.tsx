import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const h = vi.hoisted(() => ({ fetchAll: vi.fn(), stats: vi.fn(), customers: vi.fn() }));
vi.mock('../src/lib/useCasesFetch', () => ({ fetchAllUseCases: h.fetchAll }));
vi.mock('../src/lib/api', () => ({ api: { aggregateStats: h.stats, listCustomers: h.customers } }));
vi.mock('../src/components/ImpactMatrix', () => ({ ImpactMatrix: () => null }));
vi.mock('../src/components/AnalyticsDashboard', () => ({ AnalyticsDashboard: () => null }));
import { BusinessImpact } from '../src/pages/BusinessImpact';

afterEach(() => { cleanup(); vi.resetAllMocks(); });

const stats = { impact_summary: { total_savings: 0, total_revenue: 0, total_impact: 0 } };
const uc = (id: number, title: string) => ({ id, title, overall_score: 50, estimated_savings: 1, estimated_revenue: 1 });

it('V19: a slow response for the previous customer never replaces the current customer data', async () => {
  h.customers.mockResolvedValue([{ id: 1, name: 'Alpha' }, { id: 2, name: 'Beta' }]);
  h.stats.mockResolvedValue(stats);
  let resolveA!: (v: unknown) => void;
  h.fetchAll
    .mockResolvedValueOnce([]) // initial "all"
    .mockImplementationOnce(() => new Promise((r) => { resolveA = r; }))
    .mockResolvedValueOnce([uc(2, 'Beta use case')]);
  render(<MemoryRouter><BusinessImpact /></MemoryRouter>);
  await screen.findByText('Impact by Use Case Category');
  await screen.findByRole('option', { name: 'Beta' });
  const sel = () => screen.getByRole('combobox', { name: 'Business Impact selection' });
  fireEvent.change(sel(), { target: { value: '1' } });
  fireEvent.change(sel(), { target: { value: '2' } });
  expect((await screen.findAllByText('Beta use case')).length).toBeGreaterThan(0);
  await act(async () => { resolveA([uc(1, 'Alpha use case')]); });
  expect(screen.queryByText('Alpha use case')).toBeNull();
  expect(screen.getAllByText('Beta use case').length).toBeGreaterThan(0);
});

it('V18: a successful retry clears the previous error', async () => {
  h.customers.mockResolvedValue([]);
  h.stats.mockResolvedValue(stats);
  h.fetchAll.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce([uc(3, 'Recovered use case')]);
  render(<MemoryRouter><BusinessImpact /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Retry loading business impact' }));
  expect((await screen.findAllByText('Recovered use case')).length).toBeGreaterThan(0);
  expect(screen.queryByText('boom')).toBeNull();
});

it('EN16: the error state uses the shared Banner with a retry action', async () => {
  h.customers.mockResolvedValue([]);
  h.stats.mockResolvedValue(stats);
  h.fetchAll.mockRejectedValueOnce(new Error('boom'));
  const { container } = render(<MemoryRouter><BusinessImpact /></MemoryRouter>);
  await screen.findByRole('button', { name: 'Retry loading business impact' });
  expect(container.querySelector('.sail-kit-banner[data-tone="error"]')).not.toBeNull();
});

it('EN16: the empty state uses the shared EmptyState with a recovery action', async () => {
  h.customers.mockResolvedValue([]);
  h.stats.mockResolvedValue(null);
  h.fetchAll.mockResolvedValue([]);
  render(<MemoryRouter><BusinessImpact /></MemoryRouter>);
  expect(await screen.findByText('No business impact data yet')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Reload business impact for your customers' }));
  await waitFor(() => expect(h.fetchAll).toHaveBeenCalledTimes(2));
});
