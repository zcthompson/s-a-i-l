/**
 * NotificationBell — bell icon with unread count badge, opens notification panel.
 */

import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../lib/api';
import { getAuthUsername } from '../lib/auth';
import type { NotificationItem } from '../types/use_case';
import { BarChart3, Bell, LogOut, MessageCircle, RefreshCw, Settings2, Shield, User, X, type LucideIcon } from 'lucide-react';

interface NotificationBellProps {
  unreadCount: number;
  /** True when the last unread-count refresh failed (the count may be stale). */
  stale?: boolean;
  onNavigate: (view: string) => void;
}

const TYPE_ICONS: Record<string, LucideIcon> = {
  scoring: BarChart3,
  status_change: RefreshCw,
  comment: MessageCircle,
  mention: Bell,
  user_added: User,
  user_removed: LogOut,
  role_changed: Shield,
  system: Settings2,
};

export function NotificationBell({ unreadCount, stale = false, onNavigate }: NotificationBellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [markError, setMarkError] = useState<string | null>(null);
  // V20: a failed fetch is distinct from an empty inbox.
  const [fetchFailed, setFetchFailed] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const portalPanelRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);
  const username = getAuthUsername();

  useEffect(() => {
    if (!isOpen || !username) return;
    setLoading(true);
    setFetchFailed(false);
    api.getNotifications(20, false)
      .then(data => { setNotifications(data); setHasLoaded(true); setLoading(false); })
      .catch(() => { setFetchFailed(true); setLoading(false); });
  }, [isOpen, username, reloadKey]);
  const retryFetch = () => setReloadKey(k => k + 1);

  // Close panel when clicking outside
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node) && !portalPanelRef.current?.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isOpen]);

  // UX-44 keyboard contract: focus moves into the panel on open; Escape
  // closes it and returns focus to the bell.
  useEffect(() => {
    if (!isOpen) return;
    const first = portalPanelRef.current?.querySelector<HTMLElement>(
      'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    (first ?? portalPanelRef.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setIsOpen(false);
      bellRef.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen]);

  const handleMarkRead = (id: number) => {
    api.markNotificationRead(id).catch(() => {});
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const handleMarkAllRead = async () => {
    // V11: only server-confirmed rows flip to read; failures stay unread.
    const targets = notifications.filter(n => !n.read).map(n => n.id);
    const results = await Promise.allSettled(targets.map(id => api.markNotificationRead(id)));
    const done = new Set(targets.filter((_, i) => results[i]!.status === 'fulfilled'));
    const failed = targets.length - done.size;
    setNotifications(prev => prev.map(n => (done.has(n.id) ? { ...n, read: true } : n)));
    setMarkError(failed > 0 ? `Could not mark ${failed} of ${targets.length} — they remain unread` : null);
  };

  const handleDismiss = (id: number) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const timeAgo = (iso: string) => {
    const now = Date.now();
    const then = new Date(iso).getTime();
    const diff = now - then;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  };

  return (
    <div style={{ position: 'relative' }} ref={panelRef}>
      {/* Bell button */}
      <button
       
        ref={bellRef}
        aria-label={unreadCount === 0 ? 'Notifications' : `Notifications, ${unreadCount} unread${stale ? ' (count may be stale — last refresh failed)' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        style={{
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          fontSize: '1.25rem',
          padding: '4px',
          position: 'relative',
        }}
      >
        <Bell size={20} aria-hidden />
        {unreadCount > 0 && (
          <span
            style={{
              position: 'absolute',
              top: '-2px',
              right: '-4px',
              background: 'var(--status-negative)',
              color: 'var(--on-danger)',
              fontSize: 'var(--text-12)',
              fontWeight: 'bold',
              borderRadius: 'var(--radius-pill)',
              minWidth: '18px',
              height: '18px',
              padding: '0 4px',
              boxSizing: 'border-box',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown panel (portaled to <body> so it stays viewport-anchored
          under the dark-theme filter, which makes #root a containing block) */}
      {isOpen && createPortal(
        <>
          <div
            style={{
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 1000,
            }}
            onClick={() => setIsOpen(false)}
          />
          <div
            style={{
              position: 'fixed',
              top: '52px',
              right: '16px',
              width: 'min(380px, calc(100vw - 32px))',
              maxHeight: '480px',
              background: 'var(--neutral-0)',
              borderRadius: 'var(--radius)',
              boxShadow: 'var(--shadow-raised)',
              zIndex: 1001,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
            ref={portalPanelRef}
            role="dialog"
            aria-label="Notifications"
            aria-live="polite"
            tabIndex={-1}
          >
            {/* Header */}
            <div style={{
              padding: '12px 16px',
              borderBottom: '1px solid var(--divider)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}>
              <h3 style={{ margin: 0, fontSize: 'var(--text-16)', color: 'var(--ink)', fontWeight: 600 }}>
                Notifications
                {unreadCount > 0 && (
                  <span style={{
                    marginLeft: '6px',
                    fontSize: '0.75rem',
                    color: 'var(--status-negative)',
                    fontWeight: 'bold',
                  }}>
                    ({unreadCount} unread)
                  </span>
                )}
              </h3>
              <button
               
                aria-label="Mark all as read"
                onClick={handleMarkAllRead}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--brand-700)',
                  cursor: 'pointer',
                  fontSize: '0.75rem',
                  fontWeight: 500,
                  padding: '4px 8px',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                Mark all read
              </button>
            </div>

            {markError && (
              <div role="alert" style={{ padding: '8px 16px', background: 'var(--status-negative-soft)', color: 'var(--status-negative)', fontSize: 'var(--text-14)' }}>
                {markError}
              </div>
            )}

            {fetchFailed && hasLoaded && (
              <div role="alert" style={{ padding: '8px 16px', background: 'var(--status-warning-soft)', color: 'var(--status-warning-on-soft)', fontSize: 'var(--text-14)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span>Couldn&apos;t refresh — showing earlier notifications.</span>
                <button type="button" onClick={retryFetch} aria-label="Retry loading notifications" style={{ background: 'none', border: 'none', color: 'var(--brand-500)', cursor: 'pointer', fontSize: 'var(--text-14)', fontWeight: 600 }}>Retry</button>
              </div>
            )}

            {/* List */}
            <div style={{
              overflow: 'auto',
              flex: 1,
              maxHeight: '400px',
            }}>
              {loading ? (
                <div style={{
                  padding: '24px',
                  textAlign: 'center',
                  color: 'var(--neutral-500)',
                  fontSize: 'var(--text-14)',
                }}>
                  Loading…
                </div>
              ) : fetchFailed && !hasLoaded ? (
                <div role="alert" style={{
                  padding: '24px',
                  textAlign: 'center',
                  color: 'var(--status-negative)',
                  fontSize: 'var(--text-14)',
                }}>
                  <div>Couldn&apos;t load notifications.</div>
                  <button type="button" onClick={retryFetch} aria-label="Retry loading notifications" style={{ marginTop: '8px', background: 'none', border: '1px solid var(--divider)', borderRadius: 'var(--radius-sm)', padding: '4px 12px', color: 'var(--brand-500)', cursor: 'pointer', fontSize: 'var(--text-14)', fontWeight: 600 }}>Retry</button>
                </div>
              ) : notifications.length === 0 ? (
                <div style={{
                  padding: '24px',
                  textAlign: 'center',
                  color: 'var(--neutral-500)',
                  fontSize: 'var(--text-14)',
                }}>
                  No notifications yet
                </div>
              ) : (
                notifications.map(notification => (
                  <div
                    key={notification.id}
                    role="article"
                    aria-label={`Notification: ${notification.message}`}
                    style={{
                      padding: '12px 16px',
                      borderBottom: '1px solid var(--neutral-100)',
                      background: notification.read ? 'var(--neutral-0)' : 'var(--brand-50)',
                      transition: 'background 0.2s',
                      position: 'relative',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                      <span style={{ fontSize: 'var(--text-16)', flexShrink: 0, marginTop: '1px' }}>
                        {(() => { const TypeIcon = TYPE_ICONS[notification.type] || Bell; return <TypeIcon size={16} aria-hidden />; })()}
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{
                          fontSize: 'var(--text-14)',
                          color: 'var(--neutral-700)',
                          fontWeight: notification.read ? 400 : 600,
                          lineHeight: 'var(--lh-14)',
                        }}>
                          {notification.message}
                        </div>
                        <div style={{
                          fontSize: 'var(--text-12)',
                          color: 'var(--text-muted)',
                          marginTop: '4px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}>
                          <span>{timeAgo(notification.created_at)}</span>
                          <span style={{
                            fontSize: 'var(--text-12)',
                            textTransform: 'uppercase',
                            padding: '1px 6px',
                            borderRadius: 'var(--radius-sm)',
                            background: notification.read ? 'var(--neutral-100)' : 'var(--action-primary)',
                            color: notification.read ? 'var(--text-muted)' : 'var(--on-primary)',
                          }}>
                            {notification.type}
                          </span>
                        </div>
                      </div>
                      {/* Dismiss button */}
                      <button
                       
                        aria-label="Dismiss notification"
                        onClick={() => handleDismiss(notification.id)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--neutral-500)',
                          cursor: 'pointer',
                          fontSize: 'var(--text-14)',
                          padding: '2px 4px',
                          flexShrink: 0,
                        }}
                      >
                        <X size={14} aria-hidden />
                      </button>
                    </div>
                    {!notification.read && (
                      <button
                       
                        aria-label="Mark notification as read"
                        onClick={() => handleMarkRead(notification.id)}
                        style={{
                          position: 'absolute',
                          bottom: '4px',
                          right: '12px',
                          background: 'none',
                          border: 'none',
                          color: 'var(--brand-700)',
                          cursor: 'pointer',
                          fontSize: 'var(--text-12)',
                          fontWeight: 500,
                        }}
                      >
                        Mark as read
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            <div style={{
              padding: '10px 16px',
              borderTop: '1px solid var(--divider)',
              textAlign: 'center',
            }}>
              <button
               
                aria-label="View all notifications"
                onClick={() => {
                  setIsOpen(false);
                  onNavigate('collab-notifications');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--brand-700)',
                  cursor: 'pointer',
                  fontSize: 'var(--text-14)',
                  fontWeight: 500,
                }}
              >
                View all notifications →
              </button>
            </div>
          </div>
        </>,
        document.body
      )}
    </div>
  );
}
