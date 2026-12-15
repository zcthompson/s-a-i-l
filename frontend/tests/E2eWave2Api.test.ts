import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../src/lib/api';

afterEach(() => { vi.unstubAllGlobals(); });

it('V21: a failed body read of a 200 throws a transport error instead of returning undefined', async () => {
  const cause = new TypeError('stream aborted');
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK', text: async () => { throw cause; } })));
  const err = await api.getSalesEvaluation(1).then(() => null, (e: unknown) => e as Error & { cause?: unknown });
  expect(err).toBeInstanceOf(Error);
  expect(err?.cause).toBe(cause);
});

it('V21: a genuinely empty 200 body still resolves undefined', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, statusText: 'OK', text: async () => '' })));
  await expect(api.getSalesEvaluation(1)).resolves.toBeUndefined();
});
