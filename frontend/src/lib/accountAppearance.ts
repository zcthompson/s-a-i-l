import { getAuthToken, getAuthUsername } from './auth';
import { activatePreferenceAccount, applyAppearance, getPreferences, setPreference } from './preferences';

let persistedAccountKey: string | null = null;
function sessionKey(): string {
  return `${getAuthUsername()}|${getAuthToken() ?? ''}`;
}
export function needsAccountAppearanceSave(): boolean {
  const key = sessionKey();
  return !!getAuthUsername() && persistedAccountKey !== key;
}
export interface AccountAppearance { theme: 'light' | 'dark'; fontSize: 'small' | 'medium' | 'large' }
function valid(value: unknown): value is AccountAppearance {
  const v = value as AccountAppearance | null;
  return !!v && ['light', 'dark'].includes(v.theme) && ['small', 'medium', 'large'].includes(v.fontSize);
}
function authHeaders(token: string | null): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}
export async function synchronizeAppearance(): Promise<void> {
  const token = getAuthToken();
  const username = getAuthUsername();
  const accountKey = `${username}|${token ?? ''}`;
  activatePreferenceAccount(username);
  const response = await fetch('/api/preferences/appearance/', { signal: AbortSignal.timeout(5000), headers: authHeaders(token) });
  if (!response.ok) throw new Error('Account appearance unavailable');
  const { appearance } = await response.json();
  if (`${getAuthUsername()}|${getAuthToken() ?? ''}` !== accountKey) return;
  if (appearance === null) return; // Keep this account's local settings until explicitly saved.
  if (!valid(appearance)) throw new Error('Invalid account appearance');
  persistedAccountKey = accountKey;
  setPreference('theme', appearance.theme);
  setPreference('fontSize', appearance.fontSize);
  applyAppearance(getPreferences());
}
export async function saveAccountAppearance(): Promise<void> {
  const token = getAuthToken();
  const username = getAuthUsername();
  const accountKey = `${username}|${token ?? ''}`;
  const { theme, fontSize } = getPreferences();
  const response = await fetch('/api/preferences/appearance/', {
    method: 'PUT', signal: AbortSignal.timeout(5000), headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ theme, fontSize }),
  });
  if (!response.ok) throw new Error('Saved on this browser only. Account sync failed; try saving again.');
  if (`${getAuthUsername()}|${getAuthToken() ?? ''}` === accountKey) persistedAccountKey = accountKey;
}
