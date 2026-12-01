import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../src/lib/api';

const stubFetch = (status: number, body: unknown) => {
  const fn = vi.fn(async (..._a: unknown[]) => ({
    ok: status < 400, status, statusText: '', text: async () => JSON.stringify(body),
  }));
  vi.stubGlobal('fetch', fn);
  return fn;
};
afterEach(() => { vi.unstubAllGlobals(); });

const payload = { contacts: [], technologies: [], profile_facts: {}, notes: 'Evidence', source_ref: 'ref-1' };

it('deepIngest posts the payload to the customer endpoint', async () => {
  const report = { customer_id: 5, items: [] };
  const fetchMock = stubFetch(200, report);
  expect(await api.deepIngest(5, payload)).toEqual(report);
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(url).toBe('/api/customers/5/deep-ingest');
  expect(init.method).toBe('POST');
  expect(JSON.parse(init.body as string)).toEqual(payload);
});

it('deepIngest surfaces 422 detail and status', async () => {
  stubFetch(422, { detail: [{ loc: ['body'], msg: 'Value error, evidence is required', type: 'value_error' }] });
  await expect(api.deepIngest(5, payload)).rejects.toMatchObject({ status: 422, message: 'Value error, evidence is required' });
});
