/** V11: bulk mark-read reports partial failure; failed rows stay unread. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { apiMock } = vi.hoisted(() => ({ apiMock: { getNotifications: vi.fn(), markNotificationRead: vi.fn() } }));
vi.mock('../src/lib/api', () => ({ api: apiMock }));
vi.mock('../src/lib/auth', () => ({ getAuthUsername: () => 'tester' }));
vi.mock('../src/lib/websocket', () => ({ ws: { subscribe: () => () => {} } }));
import { NotificationsPage } from '../src/pages/NotificationsPage';
import { NotificationBell } from '../src/components/NotificationBell';

const items = [
  { id: 1, message: 'First', type: 'system', read: false, created_at: '2026-01-01T00:00:00Z' },
  { id: 2, message: 'Second', type: 'system', read: false, created_at: '2026-01-02T00:00:00Z' },
  { id: 3, message: 'Third', type: 'system', read: false, created_at: '2026-01-03T00:00:00Z' },
];
beforeEach(() => {
  apiMock.getNotifications.mockReset().mockImplementation(() => Promise.resolve(items.map(i => ({ ...i }))));
  apiMock.markNotificationRead.mockReset().mockImplementation((id: number) => (id === 2 ? Promise.reject(new Error('boom')) : Promise.resolve()));
});
afterEach(cleanup);

describe('NotificationsPage mark all read', () => {
  it('marks only fulfilled rows and reports the failures', async () => {
    render(<MemoryRouter><NotificationsPage onBack={() => {}} username="tester" /></MemoryRouter>);
    await screen.findByText('First');
    await screen.findByText('Unread (3)');
    fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Could not mark 1 of 3 — they remain unread');
    expect(screen.getByText('Unread (1)')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mark all as read' })).toBeTruthy(); // a row is still unread
  });
});

describe('NotificationBell mark all read', () => {
  it('leaves failed rows unread and surfaces an error', async () => {
    render(<NotificationBell unreadCount={3} onNavigate={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Notifications, 3 unread' }));
    await screen.findByText('First');
    fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Could not mark 1 of 3');
    expect(screen.getAllByLabelText('Mark notification as read').length).toBe(1);
  });
});
