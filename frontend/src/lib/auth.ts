import { activatePreferenceAccount } from './preferences';
import { api } from './api';
/**
 * Centralized auth state module.
 *
 * Replaces all direct localStorage usage for auth state. Auth tokens,
 * username, and admin flag are stored in a single module and exposed via
 * getter / setter functions so that every file reads/writes through the
 * same module — never localStorage directly.
 *
 * ADVISORY-ONLY CONTRACT (security, H-2): these values are stored client-side
 * and are readable by anything executing in the page (e.g. an XSS). They are
 * UI hints only — never a security decision. Authorization is enforced by the
 * server on every request; isAdmin/role/salesRole flags only choose which UI
 * surfaces to render, and must never be treated as an authorization signal.
 * A cookie-based session (httpOnly + SameSite) is the planned successor;
 * until then, token lifetime is kept short (default 480 minutes, see
 * SAIL_TOKEN_EXPIRE_MINUTES) to bound the replay window.
 */

/** Raw auth values kept in memory. */
let _token: string | null = null;
let _username: string | null = null;
let _isAdmin: boolean | null = null;
let _role = 'user';
let _salesRole: string | null = null;
let _email: string | null = null;
let _displayName: string | null = null;
let _department: string | null = null;

// Initialise from localStorage only at import time (one-shot)
if (typeof localStorage !== 'undefined') {
  try { _token = localStorage.getItem('auth_token'); } catch { /* */ }
  try { _username = localStorage.getItem('username'); } catch { /* */ }
  try { _isAdmin = localStorage.getItem('user_is_admin') === 'true'; } catch { /* */ }
  try { _role = localStorage.getItem('user_role') || 'user'; } catch { /* */ }
  try { _salesRole = localStorage.getItem('user_sales_role'); } catch { /* */ }
  try { _email = localStorage.getItem('user_email'); } catch { /* */ }
  try { _displayName = localStorage.getItem('user_display_name'); } catch { /* */ }
  try { _department = localStorage.getItem('user_department'); } catch { /* */ }
}

function storeOptional(key: string, value: string | null): void {
  try { if (value) { localStorage.setItem(key, value); } else { localStorage.removeItem(key); } } catch { /* */ }
}

/** Set auth token, username, admin flag, global role, and sales role (called after login). */
export function setAuth(token: string, username: string, isAdmin: boolean, role: string, salesRole: string | null = null): void {
  activatePreferenceAccount(username);
  _token = token;
  _username = username;
  _isAdmin = isAdmin;
  _role = role || 'user';
  _salesRole = salesRole;
  try { localStorage.setItem('auth_token', token); } catch { /* */ }
  try { localStorage.setItem('username', username); } catch { /* */ }
  try { localStorage.setItem('user_is_admin', String(isAdmin)); } catch { /* */ }
  try { localStorage.setItem('user_role', _role); } catch { /* */ }
  try { if (salesRole) { localStorage.setItem('user_sales_role', salesRole); } else { localStorage.removeItem('user_sales_role'); } } catch { /* */ }
}

/** Clear all auth state (called after logout or 401). */
export function clearAuth(): void {
  _token = null;
  _username = null;
  _isAdmin = null;
  _role = 'user';
  _salesRole = null;
  _email = null;
  _displayName = null;
  _department = null;
  try { localStorage.removeItem('auth_token'); } catch { /* */ }
  try { localStorage.removeItem('username'); } catch { /* */ }
  try { localStorage.removeItem('user_is_admin'); } catch { /* */ }
  try { localStorage.removeItem('user_role'); } catch { /* */ }
  try { localStorage.removeItem('user_sales_role'); } catch { /* */ }
  try { localStorage.removeItem('user_email'); } catch { /* */ }
  try { localStorage.removeItem('user_display_name'); } catch { /* */ }
  try { localStorage.removeItem('user_department'); } catch { /* */ }
}

/** Get the current auth token. */
export function getAuthToken(): string | null {
  return _token;
}

/** Get the current auth username. */
export function getAuthUsername(): string {
  return _username || '';
}

/** Get the current auth admin flag. */
export function getAuthIsAdmin(): boolean {
  return _isAdmin === true;
}

/** Get the caller's global role (admin, user, auditor, or ps_admin). */
export function getAuthRole(): string {
  return _role || 'user';
}

/** Get the caller's sales role (rep/inside_sales/sales_manager/sales_ops/auditor/sales_admin) or null. */
export function getAuthSalesRole(): string | null {
  return _salesRole;
}

/** Get the current auth state (re-computed from internal state). */
export function getAuthState() {
  return {
    username: getAuthUsername(),
    isAdmin: getAuthIsAdmin(),
    role: getAuthRole(),
    salesRole: getAuthSalesRole(),
    email: _email,
    displayName: _displayName,
    department: _department,
    isAuthenticated: _token !== null,
  };
}

/** Fired on window after fetchCurrentUser() stores fresh server values. */
export const AUTH_REFRESHED_EVENT = 'sail:auth-refreshed';

/**
 * Refresh the cached identity/roles from GET /api/auth/me/ so a role change
 * made by an admin is reflected without a re-login. A 401 is handled by the
 * api client (clears auth, redirects to login); any other failure (offline,
 * 5xx) keeps the cached values. Returns true when fresh values were stored.
 */
export async function fetchCurrentUser(): Promise<boolean> {
  const token = _token;
  if (!token) return false;
  let me: Awaited<ReturnType<typeof api.getMe>>;
  try {
    me = await api.getMe();
  } catch {
    return false;
  }
  // Ignore malformed payloads and responses that raced a logout/re-login.
  if (!me || typeof me.username !== 'string' || !me.username || _token !== token) return false;
  _username = me.username;
  _isAdmin = Boolean(me.is_admin);
  _role = me.role || 'user';
  _salesRole = me.sales_role ?? null;
  _email = me.email ?? null;
  _displayName = me.display_name ?? null;
  _department = me.department ?? null;
  try { localStorage.setItem('username', _username); } catch { /* */ }
  try { localStorage.setItem('user_is_admin', String(_isAdmin)); } catch { /* */ }
  try { localStorage.setItem('user_role', _role); } catch { /* */ }
  storeOptional('user_sales_role', _salesRole);
  storeOptional('user_email', _email);
  storeOptional('user_display_name', _displayName);
  storeOptional('user_department', _department);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTH_REFRESHED_EVENT));
  return true;
}

/** Refresh the in-memory auth snapshot after another tab changes storage. */
export function syncAuthFromStorage(): void {
  if (typeof localStorage === 'undefined') return;
  try { _token = localStorage.getItem('auth_token'); } catch { _token = null; }
  try { _username = localStorage.getItem('username'); } catch { _username = null; }
  try { _isAdmin = localStorage.getItem('user_is_admin') === 'true'; } catch { _isAdmin = null; }
  try { _role = localStorage.getItem('user_role') || 'user'; } catch { _role = 'user'; }
  try { _salesRole = localStorage.getItem('user_sales_role'); } catch { _salesRole = null; }
  try { _email = localStorage.getItem('user_email'); } catch { _email = null; }
  try { _displayName = localStorage.getItem('user_display_name'); } catch { _displayName = null; }
  try { _department = localStorage.getItem('user_department'); } catch { _department = null; }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== 'auth_token') return;
    syncAuthFromStorage();
    if (!event.newValue) {
      try { window.sessionStorage.removeItem('sail_session_return'); } catch { /* */ }
      window.location.assign('/login');
    } else if (event.newValue !== event.oldValue) {
      window.location.reload();
    }
  });
}
