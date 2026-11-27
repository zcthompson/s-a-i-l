import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAuth, fetchCurrentUser, getAuthState, setAuth } from '../src/lib/auth';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const me = {
  id: 7, username: 'pat', email: 'pat@example.test', display_name: 'Pat Example', department: 'Sales',
  role: 'user', sales_role: 'rep', is_admin: 0, approved: 1, created_at: '2026-01-01T00:00:00Z', is_active: 1, auth_provider: 'local',
};

describe('fetchCurrentUser (UX-08)', () => {
  beforeEach(() => {
    clearAuth();
    setAuth('tok-123', 'pat', true, 'admin', null);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    clearAuth();
  });

  it('replaces cached roles with the server values (admin revoked)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(me));
    vi.stubGlobal('fetch', fetchMock);
    expect(getAuthState().isAdmin).toBe(true);

    await expect(fetchCurrentUser()).resolves.toBe(true);

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/auth/me/');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer tok-123');
    expect(getAuthState()).toMatchObject({
      username: 'pat', isAdmin: false, role: 'user', salesRole: 'rep',
      email: 'pat@example.test', displayName: 'Pat Example', department: 'Sales', isAuthenticated: true,
    });
    expect(localStorage.getItem('user_is_admin')).toBe('false');
    expect(localStorage.getItem('user_role')).toBe('user');
  });

  it('keeps the cached state when the request fails (offline)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const before = getAuthState();

    await expect(fetchCurrentUser()).resolves.toBe(false);

    expect(getAuthState()).toEqual(before);
    expect(getAuthState()).toMatchObject({ isAdmin: true, role: 'admin', isAuthenticated: true });
  });

  it('keeps the cached state on a server error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ detail: 'boom' }, 500)));
    const before = getAuthState();
    await expect(fetchCurrentUser()).resolves.toBe(false);
    expect(getAuthState()).toEqual(before);
  });
});
