import { PageHeader } from '../components/kit';
import { EmptyState } from '../components/workspacePrimitives';
/**
 * NotificationsPage — full-screen notifications view with real-time WebSocket updates.
 */

import { useState, useEffect, useRef } from 'react';
import { useInRouterContext, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { NotificationItem } from '../types/use_case';
import { ws } from '../lib/websocket';
import { AlertTriangle, BarChart3, Bell, LogOut, MessageCircle, RefreshCw, Settings2, Shield, User, type LucideIcon } from 'lucide-react';

interface NotificationsPageProps {
  onBack: () => void;
  username: string;
}

type NotificationView = 'all' | 'unread' | 'read';

function useRoutedNotificationView(): [NotificationView, (view: NotificationView) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get('notification_filter');
  const view: NotificationView = raw === 'unread' || raw === 'read' ? raw : 'all';
  return [view, (next) => {
    if (raw === next) return;
    setParams((previous) => {
      const updated = new URLSearchParams(previous);
      updated.set('notification_filter', next);
      return updated;
    });
  }];
}

function useLocalNotificationView(): [NotificationView, (view: NotificationView) => void] {
  return useState<NotificationView>('all');
}

function useNotificationView(): [NotificationView, (view: NotificationView) => void] {
  const inRouter = useInRouterContext();
  // Router context stays stable for the mounted page.
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return inRouter ? useRoutedNotificationView() : useLocalNotificationView();
}

/** V17: page size for list views, and the route's own maximum (le=1000)
 *  used for counts — the same limit the header unread badge requests. */
const LIST_LIMIT = 100;
const COUNT_LIMIT = 1000;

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

export function NotificationsPage({ onBack, username }: NotificationsPageProps) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useNotificationView();
  // V17: single source of truth for totals — the counts request only.
  const [count, setCount] = useState({ all: 0, unread: 0, read: 0 });
  // V17: Read view — the route has no read filter, so read rows are taken from
  // the COUNT_LIMIT window and the view is labeled when that is capped.
  const [readCapped, setReadCapped] = useState(false);
  // EN6: busy + retry feedback for marking.
  const [marking, setMarking] = useState(false);
  const [retryIds, setRetryIds] = useState<number[]>([]);
  // UX audit #3: a failed count fetch used to be `/* ignore */`d, leaving the
  // badge silently stale with no indication anything went wrong. Track the
  // staleness and surface a subtle cue next to the count (same pattern as the
  // header NotificationBell's `stale` prop).
  const [countStale, setCountStale] = useState(false);
  const loadSeq = useRef(0);

  const loadNotifications = async (target: NotificationView = 'all') => {
    const seq = ++loadSeq.current;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getNotifications(target === 'read' ? COUNT_LIMIT : LIST_LIMIT, target === 'unread');
      if (seq !== loadSeq.current) return;
      let sorted = [...data].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      if (target === 'read') {
        const readRows = sorted.filter(n => n.read);
        setReadCapped(readRows.length > LIST_LIMIT || data.length >= COUNT_LIMIT);
        sorted = readRows.slice(0, LIST_LIMIT);
      }
      setNotifications(sorted);
    } catch (err: any) {
      if (seq !== loadSeq.current) return;
      setError(err.message || 'Failed to load notifications');
      setNotifications([]);
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  };

  const loadAllCounts = async () => {
    try {
      const [unread, all] = await Promise.all([
        api.getNotifications(COUNT_LIMIT, true),
        api.getNotifications(COUNT_LIMIT, false),
      ]);
      setCount({
        all: all.length, unread: unread.length,
        read: all.filter(n => n.read).length,
      });
      setCountStale(false);
    } catch {
      // UX audit #3: don't swallow the failure silently — the badge now shows
      // a "may be out of date" cue instead of pretending to be fresh.
      setCountStale(true);
    }
  };

  useEffect(() => {
    loadNotifications(view);
    return () => { loadSeq.current += 1; };
  }, [view]);

  useEffect(() => {
    loadAllCounts();
  }, []);

  // WebSocket for real-time updates
  useEffect(() => {
    if (!username) return;

    const unsubscribe = ws.subscribe('*', (message) => {
      const { type, data } = message;
      // Only process notifications that match our username
      if (type === 'scoring' || type === 'status_change' || type === 'comment' || type === 'mention' || type === 'notification_created') {
        const messageData = data as Record<string, unknown>;
        const targetUser = messageData?.user_name as string;
        if (targetUser === username) {
          // Refresh notifications to pick up new ones
          loadNotifications(view);
          loadAllCounts();
        }
      }
    });

    return () => { if (typeof unsubscribe === 'function') unsubscribe(); };
  }, [username, view]);

  // EN6: one path for single, bulk and retry marking (V11 allSettled
  // discipline — failed rows stay unread and are offered for retry).
  const markIds = async (targets: number[]) => {
    if (marking || targets.length === 0) return;
    setMarking(true);
    try {
      const results = await Promise.allSettled(targets.map(id => Promise.resolve(api.markNotificationRead(id))));
      const done = new Set(targets.filter((_, i) => results[i]!.status === 'fulfilled'));
      const failedIds = targets.filter(id => !done.has(id));
      setNotifications(prev => prev.map(n => (done.has(n.id) ? { ...n, read: true } : n)));
      setCount(prev => ({ ...prev, unread: Math.max(0, prev.unread - done.size), read: prev.read + done.size }));
      setRetryIds(failedIds);
      setError(failedIds.length > 0
        ? (targets.length === 1 ? 'Could not mark the notification as read' : `Could not mark ${failedIds.length} of ${targets.length} — they remain unread`)
        : null);
    } finally {
      setMarking(false);
    }
  };
  const handleMarkRead = (id: number) => markIds([id]);
  const handleMarkAllRead = () => markIds(notifications.filter(n => !n.read).map(n => n.id));
  const handleRetryMark = () => markIds(retryIds.filter(id => notifications.some(n => n.id === id && !n.read)));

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

  const filteredNotifications = view === 'unread'
    ? notifications.filter(n => !n.read)
    : view === 'read' ? notifications.filter(n => n.read) : notifications;

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '24px' }}>
      <PageHeader title="Notifications" pageTitle="Notifications · S-A-I-L" subtitle={<>
            {count.unread > 0
              ? `${count.unread}${count.unread >= COUNT_LIMIT ? '+' : ''} unread notification${count.unread > 1 ? 's' : ''}`
              : 'All caught up'}
            {countStale && (
              <span role="status" aria-live="polite" style={{ marginLeft: '8px', fontSize: 'var(--text-12)', color: 'var(--status-warning)' }}>
                · counts may be out of date
              </span>
            )}
      </>} actions={
        <button
         
          aria-label="Go back"
          onClick={onBack}
          style={{
            padding: '8px 16px',
            background: 'var(--neutral-100)',
            color: 'var(--neutral-700)',
            border: 'none',
            borderRadius: 'var(--radius)',
            cursor: 'pointer',
            fontSize: '0.85rem',
            fontWeight: 500,
          }}
        >
          ← Back
        </button>
      } />

      {/* View Tabs */}
      <div style={{
        display: 'flex',
        gap: '8px',
        marginBottom: '20px',
      }}>
        {(['all', 'unread', 'read'] as const).map(v => (
          <button
            key={v}
           
            aria-label={`Show ${v} notifications`}
            aria-pressed={view === v}
            onClick={() => setView(v)}
            style={{
              padding: '6px 16px',
              background: view === v ? 'var(--brand-500)' : 'var(--neutral-100)',
              color: view === v ? 'var(--neutral-0)' : 'var(--neutral-500)',
              border: 'none',
              borderRadius: 'var(--radius-pill)',
              cursor: 'pointer',
              fontSize: '0.8rem',
              fontWeight: view === v ? 600 : 400,
              transition: 'all 0.2s',
            }}
          >
            {v === 'all' ? 'All' : v === 'unread' ? `Unread (${count.unread}${count.unread >= COUNT_LIMIT ? '+' : ''})` : 'Read'}
          </button>
        ))}
      </div>

      {/* Action Bar */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '16px',
      }}>
        <div style={{ fontSize: '0.85rem', color: 'var(--neutral-500)' }}>
          {filteredNotifications.length} notification{filteredNotifications.length !== 1 ? 's' : ''}
          {view === 'read' && readCapped && ` — newest ${LIST_LIMIT} read shown`}
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          {notifications.some(n => !n.read) && (
            <button
             
              aria-label="Mark all as read"
              onClick={handleMarkAllRead}
              disabled={marking}
              aria-busy={marking || undefined}
              style={{
                opacity: marking ? 0.7 : 1,
                padding: '4px 12px',
                background: 'var(--brand-500)',
                color: 'var(--neutral-0)',
                border: 'none',
                borderRadius: 'var(--radius-sm)',
                cursor: 'pointer',
                fontSize: '0.75rem',
                fontWeight: 500,
              }}
            >
              {marking ? 'Marking…' : 'Mark all read'}
            </button>
          )}
        </div>
      </div>

      {/* Error */}
      {error && (
        <div role="alert" aria-live="assertive" style={{
          padding: '12px 16px',
          background: 'var(--status-negative-soft)',
          borderLeft: '4px solid var(--status-negative)',
          borderRadius: 'var(--radius-sm)',
          marginBottom: '16px',
          color: 'var(--status-negative)',
          fontSize: '0.85rem',
        }}>
          <span aria-hidden="true"><AlertTriangle size="1em" aria-hidden style={{ verticalAlign: 'text-bottom' }} /> </span>{error}
          {retryIds.length > 0 && (
            <button
              type="button"
              aria-label="Retry marking the remaining notifications"
              onClick={handleRetryMark}
              disabled={marking}
              style={{ marginLeft: '12px', background: 'none', border: '1px solid var(--status-negative)', borderRadius: 'var(--radius-sm)', color: 'var(--status-negative)', cursor: 'pointer', fontSize: 'var(--text-12)', fontWeight: 600, padding: '2px 10px' }}
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div role="status" aria-live="polite" style={{
          padding: '40px',
          textAlign: 'center',
          color: 'var(--neutral-500)',
          fontSize: '0.9rem',
        }}>
          Loading notifications…
        </div>
      )}

      {/* Notifications List */}
      {!loading && (
        <>
          {filteredNotifications.length === 0 ? (
            // EN19: an empty FILTER is distinct from an empty inbox.
            view === 'all' ? (
              <EmptyState title="No notifications yet" explanation="Scoring, status changes, comments and mentions that involve you will appear here." />
            ) : (
              <EmptyState
                title={view === 'unread' ? 'No unread notifications' : 'No read notifications'}
                explanation={view === 'unread' ? 'You are all caught up.' : 'Notifications you have read will appear here.'}
                actionLabel="Return to all notifications"
                onAction={() => setView('all')}
              />
            )
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {filteredNotifications.map(notification => (
                <div
                  key={notification.id}
                  role="article"
                  aria-label={`Notification: ${notification.message}`}
                  style={{
                    padding: '16px',
                    background: notification.read ? 'var(--neutral-0)' : 'var(--brand-50)',
                    borderRadius: 'var(--radius)',
                    border: notification.read ? '1px solid var(--divider)' : '1px solid var(--brand-100)',
                    transition: 'all 0.2s',
                  }}
                >
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <span style={{ fontSize: '1.2rem', flexShrink: 0 }}>
                      {(() => { const TypeIcon = TYPE_ICONS[notification.type] || Bell; return <TypeIcon size={20} aria-hidden />; })()}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{
                        fontSize: '0.9rem',
                        color: 'var(--neutral-700)',
                        fontWeight: notification.read ? 400 : 600,
                        lineHeight: '1.4',
                      }}>
                        {notification.message}
                      </div>
                      <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginTop: '8px',
                      }}>
                        <span style={{ fontSize: 'var(--text-12)', color: 'var(--neutral-500)' }}>
                          {timeAgo(notification.created_at)}
                        </span>
                        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                          <span style={{
                            fontSize: 'var(--text-12)',
                            textTransform: 'uppercase',
                            padding: '2px 8px',
                            borderRadius: 'var(--radius-sm)',
                            background: notification.read ? 'var(--neutral-100)' : 'var(--brand-500)',
                            color: notification.read ? 'var(--neutral-500)' : 'var(--neutral-0)',
                          }}>
                            {notification.type}
                          </span>
                          {!notification.read && (
                            <button
                             
                              aria-label="Mark as read"
                              onClick={() => handleMarkRead(notification.id)}
                              disabled={marking}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: 'var(--brand-700)',
                                cursor: 'pointer',
                                fontSize: 'var(--text-12)',
                                fontWeight: 500,
                                padding: '2px 8px',
                              }}
                            >
                              Mark read
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
