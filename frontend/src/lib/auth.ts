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
 * Session model (H-2 rework, 2026-11-29):
 * - The session token lives in MEMORY ONLY — never in localStorage. After a
 *   page reload the in-memory token is gone; the browser's session is carried
 *   by the httpOnly SameSite=Strict cookie set by login (see
 *   backend/auth.py). Any code that needs the bearer token (e.g. API clients
 *   on a fresh page) uses the cookie-authenticated fetch/WebSocket path.
 * - localStorage holds UIHINTS only (username, is_admin/role/salesRole,
 *   email, display name, department) — advisory, never an authorization
 *   decision. Authorization is enforced by the server on every request.
 * - The UI NEVER stores a token that escapes memory.
 */

/** Raw auth values kept in memory. */
let _token: string | null = null;
let _username: string | null = null;
let _meUsername: string | null = null;
let _isAdmin: boolean | null = null;
let _role = 'user';
let _salesRole: string | null = null;
let _email: string | null = null;
let _displayName: string | null = null;
let _department: string | null = null;

// Initialise UI hints from localStorage (one-shot). The TOKEN is never
// rehydrated from storage — it is re-read from the cookie session via
// fetchCurrentUser() (/me/), which is cookie-authenticated.
if (typeof localStorage !== 'undefined') {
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

/** Set auth token, username, admin flag, global role, and sales role (called after login).
 *
 * The token is kept in memory only — it is never persisted. The UI hints
 * (username, is_admin, role, sales_role) are persisted as advisory
 * localStorage. Cookie-based sessions carry the session after reload.
 */
export function setAuth(token: string, username: string, isAdmin: boolean, role: string, salesRole: string | null = null): void {
  activatePreferenceAccount(username);
  _token = token;
  _username = username;
  _meUsername = username;
  _isAdmin = isAdmin;
  _role = role || 'user';
  _salesRole = salesRole;
  try { localStorage.removeItem('auth_token'); } catch { /* */ }
  try { localStorage.setItem('username', username); } catch { /* */ }
  try { localStorage.setItem('user_is_admin', String(isAdmin)); } catch { /* */ }
  try { localStorage.setItem('user_role', _role); } catch { /* */ }
  try { if (salesRole) { localStorage.setItem('user_sales_role', salesRole); } else { localStorage.removeItem('user_sales_role'); } } catch { /* */ }
}

/** Clear all auth state (called after logout or 401).
 *
 * Note: the session cookie itself is cleared server-side by the logout
 * route — callers that own the UI logout should hit POST /api/auth/logout/
 * (see logout()). This clears memory + UI hints only.
 */
export function clearAuth(): void {
  _token = null;
  _username = null;
  _meUsername = null;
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
  // V1: unsubmitted import drafts are per-identity — never let them outlive
  // the session that wrote them (prefix scan; collect first, then remove).
  try {
    const storage = window.sessionStorage;
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith(IMPORT_DRAFT_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => storage.removeItem(key));
  } catch { /* */ }
}

/** sessionStorage prefix of the Intelligence Import drafts (UX-57). */
export const IMPORT_DRAFT_PREFIX = 'sail.import-draft.v1.';

const SALES_ROLES = ['rep', 'inside_sales', 'sales_manager', 'sales_ops', 'auditor', 'sales_admin'];

/** V5: mirrors backend services/sales_access.effective_role precedence
 *  exactly — is_admin → ps_admin → sales_role → legacy auditor → user. */
export function computeEffectiveRole({ isAdmin, role, salesRole }: { isAdmin: boolean; role: string | null; salesRole: string | null }): string {
  if (isAdmin) return 'system_admin';
  if (role === 'ps_admin') return 'ps_admin';
  const sr = (salesRole || '').trim();
  if (SALES_ROLES.includes(sr)) return sr;
  if ((role || '').trim() === 'auditor') return 'auditor';
  return 'user';
}

/** UX-56 create gate (backend customers.py re-checks the effective role). */
export function canCreateCustomers(identity: { isAdmin: boolean; role: string | null; salesRole: string | null }): boolean {
  const effective = computeEffectiveRole(identity);
  return identity.isAdmin || (effective !== 'auditor' && effective !== 'ps_admin');
}

/**
 * Deliberate logout: asks the server to clear the session cookie, then
 * tears down local state. Fire-and-forget on failure — the cookie expires
 * on its own, and local state is cleared regardless.
 */
export async function logout(): Promise<void> {
  try {
    await api.logout();
  } catch {
    /* best-effort — the cookie expires on its own */
  }
  clearAuth();
}

/** Get the current auth token (may be null after a reload — the cookie
 * carries the session; see module docs). */
export function getAuthToken(): string | null {
  return _token;
}

/** True when the caller has a session — either the in-memory token (just
 * logged in this page) or a fresh server identity from /me/ (after reload). */
export function isAuthenticated(): boolean {
  return _token !== null || _meUsername !== null;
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
    isAuthenticated: isAuthenticated(),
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
  _meUsername = me.username;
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
  try { _username = localStorage.getItem('username'); } catch { _username = null; }
  if (!_username) {
    _isAdmin = null;
    _role = 'user';
    _salesRole = null;
    _email = null;
    _displayName = null;
    _department = null;
    _token = null;
    _meUsername = null;
    return;
  }
  try { _isAdmin = localStorage.getItem('user_is_admin') === 'true'; } catch { _isAdmin = null; }
  try { _role = localStorage.getItem('user_role') || 'user'; } catch { _role = 'user'; }
  try { _salesRole = localStorage.getItem('user_sales_role'); } catch { _salesRole = null; }
  try { _email = localStorage.getItem('user_email'); } catch { _email = null; }
  try { _displayName = localStorage.getItem('user_display_name'); } catch { _displayName = null; }
  try { _department = localStorage.getItem('user_department'); } catch { _department = null; }
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== 'username') return;
    syncAuthFromStorage();
  });
}
