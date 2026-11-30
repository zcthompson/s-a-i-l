import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Settings } from '../src/pages/Settings';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { getPreferences, resetPreferences, setPreference } from '../src/lib/preferences';

beforeEach(() => {
  resetPreferences();
  document.documentElement.removeAttribute('data-compact');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function RouteProbe() {
  const location = useLocation();
  const navigate = useNavigate();
  return <><output data-testid="settings-url">{location.search}</output><button onClick={() => navigate(-1)}>History back</button><button onClick={() => navigate(1)}>History forward</button></>;
}

describe('Settings tab links', () => {
  it('restores a direct link and follows back and forward while preserving parameters and drafts', () => {
    render(<MemoryRouter initialEntries={['/?view=settings-appearance&settings_tab=account&extra=1']}><RouteProbe /><Settings /></MemoryRouter>);
    expect(screen.getByRole('tab', { name: 'Navigate to Account' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'Navigate to Appearance' }));
    fireEvent.click(screen.getByLabelText('Enable compact layout'));
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Navigate to About' }));
    const params = new URLSearchParams(screen.getByTestId('settings-url').textContent ?? '');
    expect(params.get('settings_tab')).toBe('about');
    expect(params.get('extra')).toBe('1');
    expect(params.get('view')).toBe('settings-appearance');
    fireEvent.click(screen.getByText('History back'));
    expect(screen.getByRole('tab', { name: 'Navigate to Appearance' }).getAttribute('aria-selected')).toBe('true');
    expect((screen.getByLabelText('Enable compact layout') as HTMLInputElement).checked).toBe(true);
    expect(getPreferences().compact).toBe(false);
    fireEvent.click(screen.getByText('History forward'));
    expect(screen.getByRole('tab', { name: 'Navigate to About' }).getAttribute('aria-selected')).toBe('true');
  });

  it('offers only the Appearance, Account and About tabs', () => {
    render(<Settings />);
    expect(screen.getByRole('tablist', { name: 'Settings sections' })).toBeTruthy();
    const tabs = screen.getAllByRole('tab').map(b => b.textContent);
    expect(tabs).toEqual(['Appearance', 'Account', 'About']);
    expect(screen.queryByRole('tab', { name: 'Navigate to Notifications' })).toBeNull();
  });

  it('falls back to Appearance for an unknown tab without applying preferences', () => {
    render(<MemoryRouter initialEntries={['/?view=settings-appearance&settings_tab=invalid']}><Settings /></MemoryRouter>);
    expect(screen.getByRole('tab', { name: 'Navigate to Appearance' }).getAttribute('aria-selected')).toBe('true');
    expect(getPreferences().emailNotif).toBe(false);
  });
});

describe('Settings draft and commit', () => {
  it('does not persist a draft, then saves and can revert compact mode', () => {
    render(<Settings />);
    const compact = screen.getByLabelText('Enable compact layout');
    fireEvent.click(compact);
    expect(getPreferences().compact).toBe(false);
    expect(screen.getByText('Unsaved changes')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Save appearance settings' }));
    expect(getPreferences().compact).toBe(true);
    expect(document.documentElement.getAttribute('data-compact')).toBe('true');
    expect(screen.getByRole('dialog', { name: 'Keep compact layout?' }).parentElement?.parentElement).toBe(document.body);

    fireEvent.click(screen.getByRole('button', { name: 'Revert' }));
    expect(getPreferences().compact).toBe(false);
    expect(document.documentElement.hasAttribute('data-compact')).toBe(false);
  });

  it('resets appearance after confirmation and leaves stored notification keys intact', async () => {
    setPreference('emailNotif', true);
    setPreference('theme', 'dark');
    // The real sync path fires a fetch; stub it so the test stays offline.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ appearance: null }), { status: 200, headers: { 'Content-Type': 'application/json' } })));
    render(<Settings />);
    fireEvent.click(screen.getByRole('button', { name: 'Reset appearance settings' }));
    // UX-14: Cancel is a no-op; Reset in the danger ConfirmDialog proceeds.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(getPreferences().theme).toBe('dark');
    fireEvent.click(screen.getByRole('button', { name: 'Reset appearance settings' }));
    expect(screen.getByRole('dialog', { name: 'Reset appearance settings to defaults?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await screen.findByText('Appearance settings reset to defaults.');
    expect(getPreferences().theme).toBe('light');
    expect(getPreferences().emailNotif).toBe(true);
  });
});
