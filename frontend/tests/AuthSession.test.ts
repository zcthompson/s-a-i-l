import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAuth, fetchCurrentUser, getAuthState, isAuthenticated, setAuth } from '../src/lib/auth';

const me = {
  id: 7, username: 'pat', email: 'pat@example.test', display_name: 'Pat Example', department: 'Sales',
  role: 'user', sales_role: 'rep', is_admin: 0, approved: 1, created_at: '2026-01-01T00:00:00Z', is_active: 1, auth_provider: 'local',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('cookie-based session (H-2 rework)', () => {
  beforeEach(() => {
    // Fresh module state — clears token + memory-only UI hints.
    clearAuth();
    localStorage.clear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    clearAuth();
    localStorage.clear();
  });

  it('token is never persisted after login', () => {
    setAuth('tok-123', 'pat', false, 'user');
    // No auth_token in localStorage — the token lives in memory only.
    expect(localStorage.getItem('auth_token')).toBeNull();
    // UI hints are persisted (advisory only).
    expect(localStorage.getItem('username')).toBe('pat');
  });

  it('isAuthenticated reflects in-memory identity vs. fresh cookie identity', () => {
    expect(isAuthenticated()).toBe(false);
    setAuth('tok-123', 'pat', false, 'user');
    expect(isAuthenticated()).toBe(true);
  });

  it('fetchCurrentUser without a token (cookie session after reload) sends no Authorization header', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(me));
    vi.stubGlobal('fetch', fetchMock);
    expect(isAuthenticated()).toBe(false);

    await expect(fetchCurrentUser()).resolves.toBe(true);

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain('/auth/me/');
    expect(new Headers(init.headers).get('Authorization')).toBeNull();
    expect(isAuthenticated()).toBe(true);
    expect(getAuthState().username).toBe('pat');
  });

  it('fetchCurrentUser returns false when the cookie session is rejected', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ detail: 'Not authenticated' }, 401)));
    await expect(fetchCurrentUser()).resolves.toBe(false);
    expect(isAuthenticated()).toBe(false);
  });
});
