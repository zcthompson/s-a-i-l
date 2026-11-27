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

describe('NotificationBell keyboard contract (UX-44)', () => {
  it('moves focus into the panel on open and Escape closes it, returning focus to the bell', async () => {
    render(<NotificationBell unreadCount={1} onNavigate={() => {}} />);
    const bell = screen.getByRole('button', { name: 'Notifications, 1 unread' });
    fireEvent.click(bell);
    const panel = screen.getByRole('dialog', { name: 'Notifications' });
    expect(panel.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Mark all as read' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Notifications, 1 unread' }));
  });

  it('returns focus to the same bell when there are no unread notifications', () => {
    render(<NotificationBell unreadCount={0} onNavigate={() => {}} />);
    const bell = screen.getByRole('button', { name: 'Notifications' });
    fireEvent.click(bell);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
    expect(document.activeElement).toBe(bell);
  });

  it('puts the live region on the panel (not the bell) and clamps the width to the viewport', () => {
    render(<NotificationBell unreadCount={1} onNavigate={() => {}} />);
    const bell = screen.getByRole('button', { name: 'Notifications, 1 unread' });
    expect(bell.hasAttribute('aria-live')).toBe(false);
    fireEvent.click(bell);
    const panel = screen.getByRole('dialog', { name: 'Notifications' });
    expect(panel.getAttribute('aria-live')).toBe('polite');
    // jsdom's CSSOM pads min() arguments oddly; compare without whitespace/padding.
    expect(panel.style.width.replace(/[\s*]/g, '')).toBe('min(380px,calc(100vw-32px))');
  });
});
