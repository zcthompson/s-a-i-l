import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { apiMock } = vi.hoisted(() => ({ apiMock: { getNotifications: vi.fn(), markNotificationRead: vi.fn() } }));
vi.mock('../src/lib/api', () => ({ api: apiMock }));
vi.mock('../src/lib/auth', () => ({ getAuthUsername: () => 'tester' }));
vi.mock('../src/lib/websocket', () => ({ ws: { subscribe: () => () => {} } }));
import { NotificationsPage } from '../src/pages/NotificationsPage';

const mk = (id: number, read: boolean) => ({ id, message: `Synthetic ${id}`, type: 'system', read, created_at: new Date(2026, 0, 1, 0, id).toISOString() });
// 150 unread (newest) + 30 read (older): the newest-100 mixed window has no read rows.
const all = [...Array.from({ length: 150 }, (_, i) => mk(1000 + i, false)), ...Array.from({ length: 30 }, (_, i) => mk(i + 1, true))];
const serve = (limit = 50, unreadOnly = false) => {
  const rows = (unreadOnly ? all.filter(n => !n.read) : all).slice().sort((a, b) => b.id - a.id).slice(0, limit);
  return Promise.resolve(rows.map(r => ({ ...r })));
};
beforeEach(() => {
  apiMock.getNotifications.mockReset().mockImplementation(serve);
  apiMock.markNotificationRead.mockReset().mockResolvedValue(undefined);
});
afterEach(cleanup);
const renderPage = (filter = 'all') => render(<MemoryRouter initialEntries={[`/?notification_filter=${filter}`]}><NotificationsPage onBack={() => {}} username="tester" /></MemoryRouter>);

it('V17: counts come from the API limit, not a 100-row window', async () => {
  renderPage();
  expect(await screen.findByText('Unread (150)')).toBeTruthy();
  expect(screen.getByText('150 unread notifications')).toBeTruthy();
  for (const call of apiMock.getNotifications.mock.calls) expect([100, 1000]).toContain(call[0]);
});

it('V17: the Read view shows read rows even when the newest 100 are all unread', async () => {
  renderPage('read');
  expect(await screen.findByText('Synthetic 30')).toBeTruthy();
  expect(screen.getByText('30 notifications')).toBeTruthy();
});

it('EN19: an empty filter offers a return to All', async () => {
  apiMock.getNotifications.mockImplementation((_limit = 50, unreadOnly = false) =>
    Promise.resolve(unreadOnly ? [] : [mk(1, true)]));
  renderPage('unread');
  expect(await screen.findByText('No unread notifications')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Return to all notifications' }));
  expect(await screen.findByText('Synthetic 1')).toBeTruthy();
});

it('EN6: bulk mark shows busy feedback and a retry for failed items', async () => {
  apiMock.getNotifications.mockImplementation(() => Promise.resolve([mk(1, false), mk(2, false)]));
  let failOnce = true;
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  apiMock.markNotificationRead.mockImplementation(async (id: number) => {
    await gate;
    if (id === 2 && failOnce) { failOnce = false; throw new Error('boom'); }
  });
  renderPage();
  await screen.findByText('Synthetic 2');
  fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
  expect((screen.getByRole('button', { name: 'Mark all as read' }) as HTMLButtonElement).disabled).toBe(true);
  release();
  fireEvent.click(await screen.findByRole('button', { name: 'Retry marking the remaining notifications' }));
  await waitFor(() => expect(apiMock.markNotificationRead).toHaveBeenLastCalledWith(2));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Retry marking the remaining notifications' })).toBeNull());
});
