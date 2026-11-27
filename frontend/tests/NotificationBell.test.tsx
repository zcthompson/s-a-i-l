import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NotificationBell } from '../src/components/NotificationBell';

vi.mock('../src/lib/auth', () => ({ getAuthUsername: () => 'tester' }));
vi.mock('../src/lib/api', () => ({
  api: {
    getNotifications: vi.fn().mockResolvedValue([
      { id: 1, type: 'system', message: 'Synthetic notification', read: false, created_at: '2026-01-01T00:00:00Z' },
    ]),
    markNotificationRead: vi.fn().mockResolvedValue(undefined),
  },
}));

afterEach(cleanup);

describe('NotificationBell outside mouse handling', () => {
  it('keeps the portaled panel open on inside mousedown and closes on outside mousedown', async () => {
    render(<NotificationBell unreadCount={1} onNavigate={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications, 1 unread' }));
    await screen.findByText('Synthetic notification');
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Mark all as read' }));
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
  });
});
