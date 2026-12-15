import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    getGlobalAdminStats: vi.fn(() => Promise.resolve({ total_users: 0, active_users: 0, pending_users: 0, admin_count: 0, total_customers: 0, total_use_cases: 0 })),
    getAllUsers: vi.fn(() => Promise.resolve([])),
    listCustomers: vi.fn(() => Promise.resolve([])),
    listVerticals: vi.fn(() => Promise.resolve({ verticals: [], departments_by_vertical: {} })),
    createUser: vi.fn(), register: vi.fn(),
  },
}));
vi.mock('../src/lib/api', () => ({ api: apiMock }));
import { AdminConsole } from '../src/components/AdminConsole';
afterEach(cleanup);

async function fillAndSubmit() {
  render(<AdminConsole onNavigate={() => undefined} showPortfolio={false} />);
  await screen.findByText('Users Management');
  fireEvent.change(screen.getByPlaceholderText('Username'), { target: { value: 'new.user' } });
  fireEvent.change(screen.getByPlaceholderText('Email'), { target: { value: 'n@example.test' } });
  fireEvent.change(screen.getByPlaceholderText('Password'), { target: { value: 'StrongPassword12!' } });
  fireEvent.click(screen.getByRole('button', { name: '+ Add User' }));
}

describe('V4 AdminConsole Add User', () => {
  it('uses the admin creation route, not self-registration', async () => {
    apiMock.createUser.mockResolvedValue({ id: 2, username: 'new.user' });
    await fillAndSubmit();
    await waitFor(() => expect(apiMock.createUser).toHaveBeenCalledTimes(1));
    expect(apiMock.createUser).toHaveBeenCalledWith({
      username: 'new.user', email: 'n@example.test', password: 'StrongPassword12!', role: 'user', approved: false, is_active: false,
    });
    expect(apiMock.register).not.toHaveBeenCalled();
    expect(await screen.findByText('User new.user created (pending approval)')).toBeTruthy();
  });
  it('surfaces the route error', async () => {
    apiMock.createUser.mockRejectedValue(new Error('Username already exists'));
    await fillAndSubmit();
    expect(await screen.findByText('Username already exists')).toBeTruthy();
  });
});
