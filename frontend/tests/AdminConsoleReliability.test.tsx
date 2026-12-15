import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    getGlobalAdminStats: vi.fn(), getAllUsers: vi.fn(), listCustomers: vi.fn(), createUser: vi.fn(),
  },
}));
vi.mock('../src/lib/api', () => ({ api: apiMock }));
import { AdminConsole } from '../src/components/AdminConsole';
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const stats = { total_users: 0, active_users: 0, pending_users: 0, admin_count: 0, total_customers: 0, total_use_cases: 0 };
const user = { id: 1, username: 'synthetic.one', email: 's@example.test', is_admin: 0, approved: 1, is_active: 1 };

it('V22: a users retrieval failure shows an actionable error with retry', async () => {
  apiMock.getGlobalAdminStats.mockResolvedValue(stats);
  apiMock.getAllUsers.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce([user]);
  render(<AdminConsole onNavigate={() => undefined} showPortfolio={false} />);
  expect(await screen.findByText(/couldn.t load users/i)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Retry loading users' }));
  expect(await screen.findByText('synthetic.one')).toBeTruthy();
  expect(screen.queryByText(/couldn.t load users/i)).toBeNull();
});

it('V22: a refresh failure after an admin change marks existing rows stale', async () => {
  apiMock.getGlobalAdminStats.mockResolvedValue(stats);
  apiMock.getAllUsers.mockResolvedValueOnce([user]).mockRejectedValueOnce(new Error('down'));
  apiMock.createUser.mockResolvedValue({});
  render(<AdminConsole onNavigate={() => undefined} showPortfolio={false} />);
  await screen.findByText('synthetic.one');
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'new.user' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'n@example.test' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPassword12!' } });
  fireEvent.click(screen.getByRole('button', { name: '+ Add User' }));
  expect(await screen.findByText(/may be out of date/i)).toBeTruthy();
  expect(screen.getByText('synthetic.one')).toBeTruthy();
});

it('V26+V25: Add User is guarded while submitting and submits via the form', async () => {
  apiMock.getGlobalAdminStats.mockResolvedValue(stats);
  apiMock.getAllUsers.mockResolvedValue([]);
  let resolve!: (v: unknown) => void;
  apiMock.createUser.mockImplementation(() => new Promise((r) => { resolve = r; }));
  render(<AdminConsole onNavigate={() => undefined} showPortfolio={false} />);
  await screen.findByText('Users Management');
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'new.user' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'n@example.test' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPassword12!' } });
  const form = screen.getByRole('form', { name: 'Add user' });
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(apiMock.createUser).toHaveBeenCalledTimes(1);
  expect((screen.getByRole('button', { name: /Adding|Add User/ }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('new.user');
  resolve({});
  await waitFor(() => expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe(''));
});
