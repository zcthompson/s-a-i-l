import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Settings } from '../src/pages/Settings';
import { resetPreferences } from '../src/lib/preferences';
import { clearAuth, setAuth } from '../src/lib/auth';
import { synchronizeAppearance } from '../src/lib/accountAppearance';

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, v: string) => store.set(key, v), removeItem: (key: string) => store.delete(key) });
  clearAuth();
  resetPreferences();
});
afterEach(() => { clearAuth(); vi.unstubAllGlobals(); cleanup(); });

// Owner ruling 2026-12-06: the "Unsaved changes" chip and the Save button must
// reflect real edits only. An account that never saved its appearance must not
// be told it has unsaved changes before it edits anything.
it('never-saved account shows no dirty state until a real edit', async () => {
  setAuth('token-never-saved', 'newbie', false, 'user');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ appearance: null }))));
  await synchronizeAppearance();
  render(<Settings />);
  expect(screen.queryByText('Unsaved changes')).toBeNull();
  const save = screen.getByRole('button', { name: 'Save appearance settings' }) as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Select dark theme' }));
  expect(screen.getByRole('status').textContent).toBe('Unsaved changes');
  expect(save.disabled).toBe(false);
});
