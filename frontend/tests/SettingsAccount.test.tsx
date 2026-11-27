import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { changeMyPassword } = vi.hoisted(() => ({ changeMyPassword: vi.fn() }));
vi.mock('../src/lib/api', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/lib/api')>()), api: { changeMyPassword } }));
vi.mock('../src/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/auth')>()),
  getAuthState: () => ({ username: 'pat', email: 'pat@example.test', department: 'Sales', displayName: 'Pat', isAdmin: false, role: 'user', salesRole: null, isAuthenticated: true }),
}));

import { Settings } from '../src/pages/Settings';

beforeEach(() => { changeMyPassword.mockReset(); });
afterEach(cleanup);

function openAccount() {
  render(<Settings />);
  fireEvent.click(screen.getByRole('button', { name: 'Show Account settings' }));
}

function fill(current: string, next: string, confirm: string) {
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: current } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: next } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: confirm } });
}

it('shows the read-only profile and confirms a successful password change', async () => {
  changeMyPassword.mockResolvedValue({ detail: 'Password updated' });
  openAccount();
  expect(screen.getByText('pat')).toBeTruthy();
  expect(screen.getByText('pat@example.test')).toBeTruthy();
  expect(screen.getByText('Sales')).toBeTruthy();

  fill('OldPassword123!', 'NewPassword456!', 'NewPassword456!');
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }));

  expect((await screen.findByRole('status')).textContent).toContain('Password updated');
  expect(changeMyPassword).toHaveBeenCalledWith('OldPassword123!', 'NewPassword456!');
  expect((screen.getByLabelText('Current password') as HTMLInputElement).value).toBe('');
});

it('blocks submit on a confirmation mismatch', () => {
  openAccount();
  fill('OldPassword123!', 'NewPassword456!', 'Different789!');
  expect(screen.getByText('Passwords do not match.')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Change password' }) as HTMLButtonElement).disabled).toBe(true);
  expect(changeMyPassword).not.toHaveBeenCalled();
});

it('shows the API error in the alert banner', async () => {
  changeMyPassword.mockRejectedValue(new Error('Current password is incorrect'));
  openAccount();
  fill('Wrong', 'NewPassword456!', 'NewPassword456!');
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Current password is incorrect');
  expect(screen.queryByRole('status')).toBeNull();
});
