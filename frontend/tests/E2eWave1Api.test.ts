import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../src/lib/api';

const stubFetch = (body: unknown = {}) => {
  const fn = vi.fn(async (..._a: unknown[]) => ({ ok: true, status: 200, statusText: '', text: async () => JSON.stringify(body) }));
  vi.stubGlobal('fetch', fn);
  return fn;
};
afterEach(() => { vi.unstubAllGlobals(); });
const urlOf = (fn: ReturnType<typeof stubFetch>, i = 0) => String((fn.mock.calls[i] as [string])[0]);

it('V2: sales-evaluation item routes have no trailing slash; list/create keep it', async () => {
  const f = stubFetch();
  await api.getSalesEvaluation(7);
  await api.updateSalesEvaluation(7, { status: 'x' });
  await api.deleteSalesEvaluation(7);
  await api.listSalesEvaluations(3);
  await api.createSalesEvaluation(3, 'n');
  expect(urlOf(f, 0)).toBe('/api/sales-evaluations/7');
  expect(urlOf(f, 1)).toBe('/api/sales-evaluations/7');
  expect(urlOf(f, 2)).toBe('/api/sales-evaluations/7');
  expect(urlOf(f, 3)).toMatch(/^\/api\/sales-evaluations\/\?customer_id=3/);
  expect(urlOf(f, 4)).toMatch(/^\/api\/sales-evaluations\/\?customer_id=3/);
});

it('EN7: getCorrelations hits the analytics correlations route, optionally scoped', async () => {
  const f = stubFetch({});
  await api.getCorrelations();
  await api.getCorrelations(5);
  expect(urlOf(f, 0)).toBe('/api/analytics/correlations/');
  expect(urlOf(f, 1)).toBe('/api/analytics/correlations/?customer_id=5');
});
