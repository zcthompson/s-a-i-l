import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../src/lib/auth', () => ({ getAuthUsername: () => 'tester' }));
vi.mock('../src/lib/api', () => ({ api: { getNotifications: h.get, markNotificationRead: vi.fn().mockResolvedValue(undefined) } }));
import { NotificationBell } from '../src/components/NotificationBell';

afterEach(() => { cleanup(); vi.resetAllMocks(); });
const open = () => fireEvent.click(screen.getByRole('button', { name: /^Notifications/ }));

it('V20: an initial fetch failure shows an error with retry, not the empty message', async () => {
  h.get.mockRejectedValueOnce(new Error('down')).mockResolvedValueOnce([
    { id: 1, type: 'system', message: 'Synthetic recovered', read: false, created_at: '2026-01-01T00:00:00Z' },
  ]);
  render(<NotificationBell unreadCount={1} onNavigate={() => {}} />);
  open();
  expect(await screen.findByText(/couldn.t load notifications/i)).toBeTruthy();
  expect(screen.queryByText('No notifications yet')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Retry loading notifications' }));
  expect(await screen.findByText('Synthetic recovered')).toBeTruthy();
  expect(screen.queryByText(/couldn.t load notifications/i)).toBeNull();
});

it('V20: a refresh failure keeps existing rows and flags the refresh failure', async () => {
  h.get.mockResolvedValueOnce([
    { id: 1, type: 'system', message: 'Synthetic kept', read: false, created_at: '2026-01-01T00:00:00Z' },
  ]).mockRejectedValueOnce(new Error('down'));
  render(<NotificationBell unreadCount={1} onNavigate={() => {}} />);
  open();
  await screen.findByText('Synthetic kept');
  fireEvent.mouseDown(document.body);
  open();
  expect(await screen.findByText(/couldn.t refresh/i)).toBeTruthy();
  expect(screen.getByText('Synthetic kept')).toBeTruthy();
});
