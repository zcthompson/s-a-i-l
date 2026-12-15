/** V9/V10: paged use-case fetch helper + full-set Business Impact totals. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { apiMock } = vi.hoisted(() => ({ apiMock: { list: vi.fn(), aggregateStats: vi.fn(), listCustomers: vi.fn() } }));
vi.mock('../src/lib/api', () => ({ api: apiMock }));
vi.mock('../src/components/ImpactMatrix', () => ({ ImpactMatrix: () => null }));
vi.mock('../src/components/AnalyticsDashboard', () => ({ AnalyticsDashboard: () => null }));
import { fetchAllUseCases } from '../src/lib/useCasesFetch';
import { BusinessImpact } from '../src/pages/BusinessImpact';

const rows = (n: number, start = 0) => Array.from({ length: n }, (_, i) => ({ id: start + i + 1, estimated_savings: 1, estimated_revenue: 0, overall_score: 50 }));
beforeEach(() => { apiMock.list.mockReset(); });
afterEach(cleanup);

describe('fetchAllUseCases', () => {
  it('pages until a short page', async () => {
    apiMock.list.mockResolvedValueOnce(rows(1000)).mockResolvedValueOnce(rows(5, 1000));
    const all = await fetchAllUseCases({ status: '', customer_id: '3' });
    expect(all).toHaveLength(1005);
    expect(apiMock.list).toHaveBeenNthCalledWith(1, { status: '', customer_id: '3', skip: 0, limit: 1000 });
    expect(apiMock.list).toHaveBeenNthCalledWith(2, { status: '', customer_id: '3', skip: 1000, limit: 1000 });
  });
  it('respects the record cap', async () => {
    apiMock.list.mockImplementation(async (p: { skip: number }) => rows(1000, p.skip));
    const all = await fetchAllUseCases({ status: '' }, { cap: 3000 });
    expect(all).toHaveLength(3000);
    expect(apiMock.list).toHaveBeenCalledTimes(3);
  });
});

describe('BusinessImpact totals', () => {
  it('sums over every page', async () => {
    apiMock.list.mockResolvedValueOnce(rows(1000)).mockResolvedValueOnce(rows(2, 1000));
    apiMock.aggregateStats.mockResolvedValue({ impact_summary: { total_savings: 0, total_revenue: 0, total_impact: 0 } });
    render(<MemoryRouter><BusinessImpact customer={{ id: 3, name: 'Acme' }} /></MemoryRouter>);
    expect((await screen.findAllByText('$1,002')).length).toBeGreaterThan(0);
  });
});
