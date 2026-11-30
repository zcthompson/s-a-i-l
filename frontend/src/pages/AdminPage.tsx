import { ActionButton } from '../components/ActionButton';
import { useDialogFocus } from '../lib/useDialogFocus';
import { useRef } from 'react';
import { useState, useEffect, useCallback } from 'react';
import type { ReactNode } from 'react';
import { ConfirmDialog, TableSkeleton, toast, usePageTitle } from '../components/kit';
import { EmptyState, RowActions, SegmentedNav } from '../components/workspacePrimitives';
import { AdminDimensionConfig } from '../components/AdminDimensionConfig';
import { createPortal } from 'react-dom';
import { api } from '../lib/api';
import { getAuthUsername } from '../lib/auth';
import type { UserResponse } from '../types/use_case';
import { AlertTriangle, Shield, Users } from 'lucide-react';

type AdminView = 'pending' | 'all-users';

interface AdminPageProps {
  onNavigate?: (view: string) => void;
  // Authoritative tab from the parent view (?view=admin-pending /
  // ?view=admin-users). The page previously kept its own tab state seeded
  // from this prop at mount only — but Home serves ONE <AdminPage> element
  // for every admin-* view, so the instance survives view changes and the
  // stale tab stuck (sidebar All Users -> Pending did nothing). The parent
  // view is the single source of truth; the in-page tabs drive it back.
  activeView?: AdminView;
}

/** UX-46: wide admin tables scroll inside their own container (never the
 *  page); an edge fade marks the side that still has hidden columns. */
export function TableScrollFrame({ children, label }: { children: ReactNode; label: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEdges({ start: el.scrollLeft > 1, end: max > 1 && el.scrollLeft < max - 1 });
  }, []);
  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);
  const fade = (side: 'left' | 'right') => ({
    position: 'absolute' as const, top: 0, bottom: 0, [side]: 0, width: 24, pointerEvents: 'none' as const, zIndex: 3,
    background: `linear-gradient(to ${side === 'left' ? 'right' : 'left'}, var(--surface-card), transparent)`,
  });
  return (
    <div data-ui="admin-table-frame" style={{ position: 'relative', minWidth: 0, maxWidth: '100%' }}>
      <div ref={scroller} data-ui="admin-table-scroll" role="region" aria-label={label} tabIndex={0} onScroll={measure}
        style={{ overflowX: 'auto', overflowY: 'visible', minWidth: 0, maxWidth: '100%', overscrollBehaviorX: 'contain' }}>
        {children}
      </div>
      {edges.start && <div aria-hidden="true" data-ui="admin-table-fade-start" style={fade('left')} />}
      {edges.end && <div aria-hidden="true" data-ui="admin-table-fade-end" style={fade('right')} />}
    </div>
  );
}

const ROLE_STYLES: Record<string, { bg: string; color: string; label: string }> = {
  admin: { bg: 'var(--brand-50)', color: 'var(--brand-700)', label: 'Admin' },
  user: { bg: 'var(--brand-50)', color: 'var(--brand-700)', label: 'User' },
  auditor: { bg: 'var(--neutral-100)', color: 'var(--neutral-700)', label: 'Auditor' },
  ps_admin: { bg: 'var(--brand-100)', color: 'var(--brand-700)', label: 'PS Admin' },
};

// Fixed table layout needs explicit widths; Actions must fit its 2x2 button grid.
const PENDING_COLUMN_WIDTHS: Record<string, string> = { Username: '190px', 'Display Name': '180px', Email: '180px', Department: '130px', 'Sales Role': '140px', Registered: '110px', Actions: '200px' };
// Fixed-width columns; User, Email and Department share the remaining width and truncate (full value in the tooltip).
const ALL_USERS_COLUMN_WIDTHS: Record<string, string | undefined> = { Registered: '105px', Department: '110px', Access: '115px', Status: '105px', Actions: '205px' };

function roleBadge(role: string) {
  return ROLE_STYLES[role] || ROLE_STYLES.user;
}

export function AdminPage({ onNavigate, activeView = 'pending' }: AdminPageProps) {
  usePageTitle(`${activeView === 'all-users' ? 'All Users' : 'Pending Approvals'} · S-A-I-L`);
  const [pendingUsers, setPendingUsers] = useState<UserResponse[]>([]);
  const [allUsers, setAllUsers] = useState<UserResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');

  // Edit modal state
  const [editingUser, setEditingUser] = useState<UserResponse | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editRole, setEditRole] = useState('user');
  const [editSalesRole, setEditSalesRole] = useState('');

  // Password-reset modal state
  const [resetUser, setResetUser] = useState<UserResponse | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const [addingUser, setAddingUser] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createUsername, setCreateUsername] = useState('');
  const [createDisplayName, setCreateDisplayName] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [createDepartment, setCreateDepartment] = useState('');
  const [createRole, setCreateRole] = useState('user');
  const [createSalesRole, setCreateSalesRole] = useState('');
  const [createActive, setCreateActive] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);
  const dialogIdentity = addingUser && activeView === 'all-users' ? 'create' : editingUser && activeView === 'all-users' ? `edit-${editingUser.id}` : resetUser ? `reset-${resetUser.id}` : null;
  useDialogFocus(dialogRef, dialogIdentity, () => {
    if (actionLoading) return;
    setAddingUser(false); setEditingUser(null); setResetUser(null);
  });

  const meUsername = getAuthUsername();

  // UX-47: the Scoring tab is local to this page (Home maps only the
  // admin-pending / admin-users views). It is shown inside AdminPage, which
  // Home renders for admins only. A parent view change returns to it.
  const [scoringTab, setScoringTab] = useState(false);
  useEffect(() => { setScoringTab(false); }, [activeView]);
  const shownTab = scoringTab ? 'scoring' : activeView;

  // Effective role: is_admin is the source of admin authority, so an
  // account with is_admin=1 always shows as Admin regardless of its label.
  const effRole = (user: UserResponse) =>
    user.is_admin === 1 ? 'admin' : (user.role || 'user');

  const loadUsers = async () => {
    try {
      setLoading(true);
      setError(null);
      const [pending, all] = await Promise.all([
        api.getPendingUsers(),
        api.getAllUsers(),
      ]);
      setPendingUsers(pending);
      setAllUsers(all);
    } catch (err: any) {
      setError(err.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleApprove = async (username: string) => {
    setActionLoading(username);
    setError(null);
    try {
      await api.approveUser(username);
      await loadUsers();
    } catch (err: any) {
      setError(err.message || 'Approval failed');
    } finally {
      setActionLoading(null);
    }
  };

  const isSelf = (user: UserResponse) => user.username === meUsername;

  const openEdit = (user: UserResponse) => {
    setEditingUser(user);
    setEditDisplayName(user.display_name || '');
    setEditEmail(user.email || '');
    setEditDepartment(user.department || '');
    setEditRole(effRole(user));
    setEditSalesRole(user.sales_role || '');
  };

  const saveEdit = async () => {
    if (!editingUser) return;
    setActionLoading(`edit-${editingUser.id}`);
    setError(null);
    setSuccess(null);
    try {
      const payload: {
        display_name: string;
        email: string;
        department: string;
        role?: string;
        sales_role: string | null;
      } = {
        display_name: editDisplayName,
        email: editEmail,
        department: editDepartment,
        sales_role: editSalesRole || null,
      };
      // Role is editable for other users only (backend enforces this too).
      if (!isSelf(editingUser)) {
        payload.role = editRole;
      }
      await api.updateUser(editingUser.id, payload);
      const updatedUsername = editingUser.username;
      setEditingUser(null);
      await loadUsers();
      setSuccess(`Saved ${updatedUsername}.`);
    } catch (err: any) {
      setError(err.message || 'Update failed');
    } finally {
      setActionLoading(null);
    }
  };

  const openReset = (user: UserResponse) => {
    setResetUser(user);
    setNewPassword('');
  };

  const saveReset = async () => {
    if (!resetUser) return;
    setActionLoading(`reset-${resetUser.id}`);
    setError(null);
    try {
      await api.resetUserPassword(resetUser.id, newPassword);
      const username = resetUser.username;
      setResetUser(null);
      setNewPassword('');
      setSuccess(`Password reset for ${username}.`);
    } catch (err: any) {
      setError(err.message || 'Password reset failed');
    } finally {
      setActionLoading(null);
    }
  };

  // UX-14: activate/deactivate/delete confirm through the kit ConfirmDialog.
  const [pendingConfirm, setPendingConfirm] = useState<
    | { kind: 'active'; user: UserResponse; active: boolean }
    | { kind: 'delete'; user: UserResponse }
    | null
  >(null);
  const handleSetActive = (user: UserResponse, active: boolean) => setPendingConfirm({ kind: 'active', user, active });
  const handleDelete = (user: UserResponse) => setPendingConfirm({ kind: 'delete', user });

  const performSetActive = async (user: UserResponse, active: boolean) => {
    const verb = active ? 'activate' : 'deactivate';
    setActionLoading(`${verb}-${user.id}`);
    setError(null);
    try {
      if (active) {
        await api.activateUser(user.id);
      } else {
        await api.deactivateUser(user.id);
      }
      await loadUsers();
      toast(`Account "${user.username}" ${active ? 'activated' : 'deactivated'}.`, { tone: 'success' });
    } catch (err: any) {
      setError(err.message || 'Action failed');
    } finally {
      setActionLoading(null);
    }
  };

  const performDelete = async (user: UserResponse) => {
    setActionLoading(`delete-${user.id}`);
    setError(null);
    try {
      await api.deleteUser(user.id);
      await loadUsers();
      toast(`User "${user.username}" deleted.`, { tone: 'success' });
    } catch (err: any) {
      setError(err.message || 'Delete failed');
    } finally {
      setActionLoading(null);
    }
  };

  const openCreate = () => {
    setCreateError(null);
    setCreateUsername('');
    setCreateDisplayName('');
    setCreateEmail('');
    setCreatePassword('');
    setCreateDepartment('');
    setCreateRole('user');
    setCreateSalesRole('');
    setCreateActive(false);
    setAddingUser(true);
  };

  const saveCreate = async () => {
    setActionLoading('create-user');
    setCreateError(null);
    setSuccess(null);
    try {
      await api.createUser({
        username: createUsername.trim(),
        ...(createDisplayName.trim() ? { display_name: createDisplayName.trim() } : {}),
        ...(createEmail.trim() ? { email: createEmail.trim() } : {}),
        password: createPassword,
        ...(createDepartment ? { department: createDepartment } : {}),
        role: createRole,
        ...(createSalesRole ? { sales_role: createSalesRole } : {}),
        approved: createActive,
        is_active: createActive,
      });
      const username = createUsername.trim();
      setAddingUser(false);
      setSuccess(`Created ${username}.`);
      await loadUsers();
    } catch (err: any) {
      setCreateError(err.message || 'User creation failed');
    } finally {
      setActionLoading(null);
    }
  };

  const filteredAllUsers = allUsers.filter(u => {
    const matchesSearch = u.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.display_name && u.display_name.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesStatus = statusFilter === 'all' ||
      (statusFilter === 'active' && u.is_active === 1) ||
      (statusFilter === 'inactive' && u.is_active === 0) ||
      (statusFilter === 'approved' && u.approved === 1) ||
      (statusFilter === 'pending' && u.approved === 0);
    const matchesRole = roleFilter === 'all' || effRole(u) === roleFilter;
    return matchesSearch && matchesStatus && matchesRole;
  });

  const pendingFiltered = pendingUsers.filter(u => {
    const matchesSearch = u.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.email || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.display_name && u.display_name.toLowerCase().includes(searchTerm.toLowerCase()));
    return matchesSearch;
  });



  const modalOverlayStyle: React.CSSProperties = {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.45)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  };

  const modalInputStyle: React.CSSProperties = {
    width: '100%',
    padding: '8px 10px',
    border: '1px solid var(--divider)',
    borderRadius: 'var(--radius)',
    fontSize: '0.9rem',
    boxSizing: 'border-box',
    background: 'var(--neutral-0)', color: 'var(--ink)',
    marginBottom: '12px',
  };

  return (
    <div style={{ padding: 'clamp(10px, 3vw, 24px)', maxWidth: '1400px', minWidth: 0, margin: '0 auto', boxSizing: 'border-box' }}>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ margin: '0 0 4px 0', fontSize: '1.8rem', color: 'var(--ink)' }}><Shield size={20} aria-hidden style={{ flexShrink: 0, verticalAlign: 'middle' }} /> Administration</h1>
        <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 'var(--text-16)' }}>Manage users, roles, account status, and scoring governance</p>
      </div>

      {/* View Tabs — drive the parent view (?view= param is the single
          source of truth), so sidebar nav, in-page tabs, refresh, and
          back/forward all agree on the active tab. */}
      <SegmentedNav
        variant="primary"
        ariaLabel="User administration views"
        items={[
          { id: 'pending', label: `Pending Approvals (${pendingUsers.length})` },
          { id: 'all-users', label: `All Users (${allUsers.length})` },
          { id: 'scoring', label: 'Scoring' },
        ]}
        activeId={shownTab}
        onChange={(id) => {
          if (id === 'scoring') { setScoringTab(true); return; }
          setScoringTab(false);
          if (id !== activeView) onNavigate?.(id === 'pending' ? 'admin-pending' : 'admin-users');
        }}
      />

      {shownTab === 'scoring' ? null : loading ? (
        <div role="status" aria-live="polite" aria-label="Loading users" style={{ marginBottom: '16px' }}><TableSkeleton columns={7} /></div>
      ) : error ? (
        <div role="alert" aria-live="assertive" style={{ padding: '16px', background: 'var(--status-negative-soft)', borderLeft: '4px solid var(--status-negative)', marginBottom: '16px' }}>
          <span aria-hidden="true"><AlertTriangle size="1em" aria-hidden style={{ verticalAlign: 'text-bottom' }} /> </span><span style={{ color: 'var(--status-negative-on-soft)', fontWeight: 500 }}>{error}</span>
          <button aria-label="Retry loading users" onClick={loadUsers} style={{ marginLeft: '16px', background: 'var(--neutral-0)', border: '1px solid var(--status-negative)', borderRadius: 'var(--radius-sm)', color: 'var(--status-negative)', cursor: 'pointer' }}>Retry</button>
        </div>
      ) : null}
      {success && (
        <div role="status" aria-live="polite" style={{ padding: '10px 14px', background: 'var(--status-positive-soft)', color: 'var(--status-positive-on-soft)', borderLeft: '4px solid var(--status-positive)', marginBottom: '16px', fontWeight: 500 }}>
          {success}
        </div>
      )}

      {shownTab === 'scoring' && <AdminDimensionConfig />}

      {/* Pending Approvals View */}
      {shownTab === 'pending' && (
        <div style={{ background: 'var(--neutral-0)', borderRadius: 'var(--radius)', border: '1px solid var(--divider)', overflow: 'hidden', minWidth: 0 }}>
          <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--divider)' }}>
            <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--neutral-700)' }}>
              Pending User Approvals
            </h3>
          </div>
          {pendingFiltered.length === 0 ? (
            <div style={{ padding: '16px' }}>
              <EmptyState title="No pending users" explanation="All registrations have been processed." actionLabel="View all users" onAction={() => onNavigate?.('admin-users')} />
            </div>
          ) : (
            <TableScrollFrame label="Pending user approvals">
            <table style={{ width: '100%', minWidth: '1130px', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--divider)' }}>
                  {['Username', 'Display Name', 'Email', 'Department', 'Sales Role', 'Registered', 'Actions'].map(h => (
                    <th key={h} data-ui={h === 'Username' ? 'sticky-user-cell' : h === 'Actions' ? 'sticky-actions-cell' : undefined} style={{ padding: '12px 12px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-500)', whiteSpace: 'nowrap', width: PENDING_COLUMN_WIDTHS[h], position: h === 'Username' || h === 'Actions' ? 'sticky' : undefined, left: h === 'Username' ? 0 : undefined, right: h === 'Actions' ? 0 : undefined, zIndex: h === 'Username' || h === 'Actions' ? 2 : undefined, background: 'var(--neutral-0)' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pendingFiltered.map(user => {
                  const inlineEditing = editingUser?.id === user.id;
                  const inlineInputStyle: React.CSSProperties = {
                    width: '100%', minWidth: '110px', padding: '6px 8px',
                    border: '1px solid var(--divider)', borderRadius: 'var(--radius-sm)',
                    fontSize: '0.82rem', boxSizing: 'border-box',
                  };
                  return (
                    <tr key={user.id} style={{ borderBottom: '1px solid var(--neutral-100)' }}>
                      <td title={user.username} data-ui="sticky-user-cell" style={{ padding: '12px 12px', fontWeight: 500, color: 'var(--ink)', maxWidth: '190px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', position: 'sticky', left: 0, zIndex: 1, background: 'var(--neutral-0)' }}>{user.username}</td>
                      <td title={user.display_name || undefined} style={{ padding: '12px 12px', color: 'var(--neutral-500)', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {inlineEditing ? <input aria-label={`Display name for ${user.username}`} value={editDisplayName} onChange={e => setEditDisplayName(e.target.value)} style={inlineInputStyle} /> : (user.display_name || '—')}
                      </td>
                      <td title={user.email || undefined} style={{ padding: '12px 12px', color: 'var(--neutral-500)', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {inlineEditing ? <input type="email" aria-label={`Email for ${user.username}`} value={editEmail} onChange={e => setEditEmail(e.target.value)} style={inlineInputStyle} /> : (user.email || '— (not set yet)')}
                      </td>
                      <td style={{ padding: '12px 12px', color: 'var(--neutral-500)' }}>
                        {inlineEditing ? (
                          <select aria-label={`Department for ${user.username}`} value={editDepartment} onChange={e => setEditDepartment(e.target.value)} style={inlineInputStyle}>
                            <option value="">—</option>
                            <option value="Sales">Sales</option>
                            <option value="PS">PS</option>
                            <option value="MS">MS</option>
                            <option value="Global Administrator">Global Administrator</option>
                          </select>
                        ) : (user.department || '—')}
                      </td>
                      <td style={{ padding: '12px 12px', color: 'var(--neutral-500)' }}>
                        {inlineEditing ? (
                          <select aria-label={`Sales role for ${user.username}`} value={editSalesRole} onChange={e => setEditSalesRole(e.target.value)} style={inlineInputStyle}>
                            <option value="">—</option>
                            <option value="rep">Rep</option>
                            <option value="inside_sales">Inside Sales</option>
                            <option value="sales_manager">Sales Manager</option>
                            <option value="sales_ops">Sales Ops</option>
                            <option value="sales_admin">Sales Admin</option>
                            <option value="auditor">Auditor</option>
                          </select>
                        ) : (user.sales_role || '—')}
                      </td>
                      <td style={{ padding: '12px 12px', color: 'var(--neutral-500)', fontSize: '0.85rem' }}>
                        {new Date(user.created_at).toLocaleDateString()}
                      </td>
                      <td data-ui="sticky-actions-cell" style={{ padding: '12px 12px', whiteSpace: 'nowrap', position: 'sticky', right: 0, zIndex: 1, background: 'var(--neutral-0)' }}>
                        {inlineEditing ? (
                          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                            <ActionButton variant="primary" density="compact" busy={actionLoading === `edit-${user.id}`} aria-label={`Save user ${user.username}`} onClick={saveEdit}>Save</ActionButton>
                            <ActionButton variant="quiet" density="compact" aria-label={`Cancel editing ${user.username}`} onClick={() => setEditingUser(null)}>Cancel</ActionButton>
                          </div>
                        ) : (
                          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                            <ActionButton variant="secondary" density="compact" aria-label={`Edit user ${user.username}`} onClick={() => openEdit(user)}>Edit</ActionButton>
                            <ActionButton variant="primary" density="compact" busy={actionLoading === user.username} aria-label={`Approve user ${user.username}`} onClick={() => handleApprove(user.username)}>Approve</ActionButton>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </TableScrollFrame>
          )}
        </div>
      )}

      {/* All Users View */}
      {shownTab === 'all-users' && (
        <div>
          {/* Filters */}
          <div style={{ background: 'var(--neutral-0)', borderRadius: 'var(--radius)', boxShadow: 'var(--shadow-card)', padding: '16px 24px', marginBottom: '16px', display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <input aria-label="Search users..."
              placeholder="Search users..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              style={{ padding: '8px 12px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', fontSize: '0.9rem', background: 'var(--neutral-0)', color: 'var(--ink)', flex: 1, minWidth: '160px' }}
            />
            <select aria-label="Filter by status"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              style={{ padding: '8px 12px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', fontSize: '0.9rem', background: 'var(--neutral-0)', color: 'var(--ink)' }}
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
            </select>
            <select aria-label="Filter by role"
              value={roleFilter}
              onChange={e => setRoleFilter(e.target.value)}
              style={{ padding: '8px 12px', border: '1px solid var(--divider)', borderRadius: 'var(--radius)', fontSize: '0.9rem', background: 'var(--neutral-0)', color: 'var(--ink)' }}
            >
              <option value="all">All Roles</option>
              <option value="admin">Admin</option>
              <option value="user">User</option>
              <option value="auditor">Auditor</option>
              <option value="ps_admin">PS Admin</option>
            </select>
            {(searchTerm || statusFilter !== 'all' || roleFilter !== 'all') && (
              <ActionButton variant="quiet" aria-label="Clear filters"
                onClick={() => { setSearchTerm(''); setStatusFilter('all'); setRoleFilter('all'); }}
              >
                Clear
              </ActionButton>
            )}
            <ActionButton variant="primary" aria-label="Add user" onClick={openCreate}>
              + Add User
            </ActionButton>
          </div>

          {/* User Table */}
          <div style={{ background: 'var(--neutral-0)', borderRadius: 'var(--radius)', border: '1px solid var(--divider)', overflow: 'hidden', minWidth: 0 }}>
            {filteredAllUsers.length === 0 ? (
              <div style={{ padding: '16px' }}>
                <EmptyState title="No users found" explanation="No user matches the current search and filters." actionLabel="Clear filters" onAction={() => { setSearchTerm(''); setStatusFilter('all'); setRoleFilter('all'); }} />
              </div>
            ) : (
              <TableScrollFrame label="All users">
                <table style={{ width: '100%', minWidth: '900px', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--divider)' }}>
                      {['User', 'Email', 'Registered', 'Department', 'Access', 'Status', 'Actions'].map(h => (
                        <th key={h} data-ui={h === 'User' ? 'sticky-user-cell' : h === 'Actions' ? 'sticky-actions-cell' : undefined} style={{ padding: '12px 12px', textAlign: 'left', fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-500)', whiteSpace: 'nowrap', width: ALL_USERS_COLUMN_WIDTHS[h], position: h === 'User' || h === 'Actions' ? 'sticky' : undefined, left: h === 'User' ? 0 : undefined, right: h === 'Actions' ? 0 : undefined, zIndex: h === 'User' || h === 'Actions' ? 2 : undefined, background: 'var(--neutral-0)' }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAllUsers.map(user => {
                      const self = isSelf(user);
                      const badge = roleBadge(effRole(user));
                      const busy = actionLoading !== null && actionLoading.endsWith(`-${user.id}`);
                      return (
                        <tr key={user.id} style={{ borderBottom: '1px solid var(--neutral-100)', background: self ? 'var(--brand-50)' : 'transparent' }}>
                          <td title={user.display_name ? `${user.username} — ${user.display_name}` : user.username} data-ui="sticky-user-cell" style={{ padding: '12px 12px', fontWeight: 500, color: 'var(--ink)', overflow: 'hidden', position: 'sticky', left: 0, zIndex: 1, background: self ? 'var(--brand-50)' : 'var(--neutral-0)' }}>
                            <span style={{ display: 'flex', maxWidth: '100%', alignItems: 'center', gap: '6px' }}><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.username}</span>{self && <span style={{ fontSize: '0.7rem', color: 'var(--brand-700)', fontWeight: 700, flexShrink: 0 }}>YOU</span>}</span>
                            <span style={{ display: 'block', fontSize: '0.8rem', fontWeight: 400, color: 'var(--neutral-500)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.display_name || 'No display name'}</span>
                          </td>
                          <td title={user.email || undefined} style={{ padding: '12px 12px', color: 'var(--neutral-500)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.email || 'Not set'}</td>
                          <td style={{ padding: '12px 12px', color: 'var(--neutral-500)', fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
                            {new Date(user.created_at).toLocaleDateString()}
                          </td>
                          <td title={user.department || undefined} style={{ padding: '12px 12px', color: 'var(--neutral-500)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user.department || '—'}</td>
                          <td style={{ padding: '12px 12px' }}>
                            <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                              <span title="Role" style={{ padding: '2px 8px', borderRadius: 'var(--radius)', fontSize: '0.75rem', fontWeight: 600, background: badge.bg, color: badge.color }}>{badge.label}</span>
                              <span title="Sign-in provider" style={{ padding: '2px 8px', borderRadius: 'var(--radius)', fontSize: '0.75rem', fontWeight: 600, background: user.auth_provider === 'ldap' ? 'var(--brand-50)' : 'var(--neutral-100)', color: user.auth_provider === 'ldap' ? 'var(--brand-700)' : 'var(--neutral-700)' }}>{user.auth_provider === 'ldap' ? 'Directory' : 'Local'}</span>
                            </span>
                          </td>
                          <td style={{ padding: '12px 12px' }}>
                            <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                              <span style={{ padding: '2px 8px', borderRadius: 'var(--radius)', fontSize: '0.75rem', fontWeight: 600, background: user.is_active === 1 ? 'var(--status-positive-soft)' : 'var(--status-negative-soft)', color: user.is_active === 1 ? 'var(--status-positive)' : 'var(--status-negative)' }}>{user.is_active === 1 ? 'Active' : 'Inactive'}</span>
                              <span style={{ padding: '2px 8px', borderRadius: 'var(--radius)', fontSize: '0.75rem', fontWeight: 600, background: user.approved === 1 ? 'var(--brand-100)' : 'var(--status-warning-soft)', color: user.approved === 1 ? 'var(--brand-700)' : 'var(--status-warning)' }}>{user.approved === 1 ? 'Approved' : 'Pending'}</span>
                            </span>
                          </td>
                          <td data-ui="sticky-actions-cell" style={{ padding: '12px 12px', whiteSpace: 'nowrap', position: 'sticky', right: 0, zIndex: 1, background: self ? 'var(--brand-50)' : 'var(--neutral-0)' }}>
                            {/* One visible action (Edit) + an overflow menu
                                for the rest: four inline buttons made this
                                sticky column wide enough to push the table
                                off-screen on laptop viewports. */}
                            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                              <ActionButton variant="secondary" density="compact" aria-label={`Edit user ${user.username}`} onClick={() => openEdit(user)}>Edit</ActionButton>
                              <RowActions
                                ariaLabel={`More actions for ${user.username}`}
                                items={[
                                  { label: `Reset password for ${user.username}`, onClick: () => openReset(user), disabled: user.auth_provider === 'ldap' },
                                  ...(self ? [] : [
                                    { label: `${user.is_active === 1 ? 'Deactivate' : 'Activate'} ${user.username}`, onClick: () => handleSetActive(user, user.is_active !== 1), disabled: busy, destructive: user.is_active === 1 },
                                    { label: `Delete user ${user.username}`, onClick: () => handleDelete(user), disabled: busy, destructive: true },
                                  ]),
                                ]}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TableScrollFrame>
            )}
          </div>
        </div>
      )}

      {/* Edit User Modal (portaled to <body> so it stays viewport-anchored
          under the dark-theme filter, which makes #root a containing block) */}
      {editingUser && activeView === 'all-users' && createPortal(
        <div data-ui="admin-dialog" ref={dialogRef} tabIndex={-1} style={modalOverlayStyle} role="dialog" aria-modal="true" aria-label={`Edit user ${editingUser.username}`}>
          <div style={{ background: 'var(--neutral-0)', borderRadius: 'var(--radius)', padding: '24px', width: '420px', maxWidth: '90vw', maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', boxShadow: 'var(--shadow-raised)' }}>
            <h3 style={{ margin: '0 0 16px 0', fontSize: '1.1rem', color: 'var(--ink)' }}>Edit {editingUser.username}</h3>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: '4px' }} htmlFor="edit-display-name">Display Name</label>
            <input id="edit-display-name" aria-label="Display name"
              value={editDisplayName}
              onChange={e => setEditDisplayName(e.target.value)}
              style={modalInputStyle}
            />
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: '4px' }} htmlFor="edit-email">Email</label>
            <input id="edit-email" type="email" aria-label="Email"
              value={editEmail}
              onChange={e => setEditEmail(e.target.value)}
              style={modalInputStyle}
            />
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: '4px' }} htmlFor="edit-department">Department</label>
            <select id="edit-department" aria-label="Department"
              value={editDepartment}
              onChange={e => setEditDepartment(e.target.value)}
              style={modalInputStyle}
            >
              <option value="">—</option>
              <option value="Sales">Sales</option>
              <option value="PS">PS</option>
              <option value="MS">MS</option>
              <option value="Global Administrator">Global Administrator</option>
            </select>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: '4px' }} htmlFor="edit-role">Role</label>
            <select id="edit-role" aria-label="Role"
              value={editRole}
              onChange={e => setEditRole(e.target.value)}
              disabled={isSelf(editingUser)}
              style={{ ...modalInputStyle, opacity: isSelf(editingUser) ? 0.6 : 1 }}
            >
              <option value="admin">Admin (global privileges)</option>
              <option value="user">User (assigned customers)</option>
              <option value="auditor">Auditor (read-only)</option>
              <option value="ps_admin">PS Admin</option>
            </select>
            {isSelf(editingUser) && (
              <p style={{ fontSize: '0.8rem', color: 'var(--neutral-500)', margin: '0 0 12px 0' }}>You cannot change your own role.</p>
            )}
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: '4px' }} htmlFor="edit-sales-role">Sales Role</label>
            <select id="edit-sales-role" aria-label="Sales role"
              value={editSalesRole}
              onChange={e => setEditSalesRole(e.target.value)}
              style={modalInputStyle}
            >
              <option value="">—</option>
              <option value="rep">Rep</option>
              <option value="inside_sales">Inside Sales</option>
              <option value="sales_manager">Sales Manager</option>
              <option value="sales_ops">Sales Ops</option>
              <option value="sales_admin">Sales Admin</option>
              <option value="auditor">Auditor</option>
            </select>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <ActionButton variant="quiet" aria-label="Cancel edit"
                disabled={actionLoading !== null} onClick={() => setEditingUser(null)}
              >
                Cancel
              </ActionButton>
              <ActionButton variant="primary" busy={actionLoading === `edit-${editingUser.id}`} aria-label="Save changes"
                onClick={saveEdit}
                disabled={actionLoading === `edit-${editingUser.id}`}
              >
                Save Changes
              </ActionButton>
            </div>
          </div>
        </div>,
        document.body
      )}

      {addingUser && activeView === 'all-users' && createPortal(
        <div data-ui="admin-dialog" ref={dialogRef} tabIndex={-1} style={modalOverlayStyle} role="dialog" aria-modal="true" aria-label="Add user">
          <div style={{ background: 'var(--neutral-0)', borderRadius: 'var(--radius)', padding: '24px', width: '460px', maxWidth: '90vw', maxHeight: '90vh', overflowY: 'auto', boxShadow: 'var(--shadow-raised)' }}>
            <h3 style={{ margin: '0 0 16px', fontSize: '1.1rem', color: 'var(--ink)' }}><Users size={20} aria-hidden style={{ flexShrink: 0, verticalAlign: 'middle' }} /> Add User</h3>
            {createError && <div role="alert" style={{ padding: '10px 12px', marginBottom: '12px', color: 'var(--status-negative-on-soft)', background: 'var(--status-negative-soft)', borderRadius: 'var(--radius)' }}>{createError}</div>}
            <label htmlFor="create-username" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-700)' }}>Username</label>
            <input id="create-username" aria-label="New user username" value={createUsername} onChange={e => setCreateUsername(e.target.value)} style={modalInputStyle} />
            <label htmlFor="create-display-name" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-700)' }}>Display Name</label>
            <input id="create-display-name" aria-label="New user display name" value={createDisplayName} onChange={e => setCreateDisplayName(e.target.value)} style={modalInputStyle} />
            <label htmlFor="create-email" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-700)' }}>Email (optional)</label>
            <input id="create-email" type="email" aria-label="New user email" value={createEmail} onChange={e => setCreateEmail(e.target.value)} style={modalInputStyle} />
            <label htmlFor="create-password" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-700)' }}>Password</label>
            <input id="create-password" type="password" aria-label="New user password" value={createPassword} onChange={e => setCreatePassword(e.target.value)} style={modalInputStyle} />
            <label htmlFor="create-department" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-700)' }}>Department</label>
            <select id="create-department" aria-label="New user department" value={createDepartment} onChange={e => setCreateDepartment(e.target.value)} style={modalInputStyle}>
              <option value="">—</option><option value="Sales">Sales</option><option value="PS">PS</option><option value="MS">MS</option><option value="Global Administrator">Global Administrator</option>
            </select>
            <label htmlFor="create-role" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-700)' }}>Role</label>
            <select id="create-role" aria-label="New user role" value={createRole} onChange={e => setCreateRole(e.target.value)} style={modalInputStyle}>
              <option value="user">User</option><option value="admin">Admin</option><option value="auditor">Auditor</option><option value="ps_admin">PS Admin</option>
            </select>
            <label htmlFor="create-sales-role" style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-700)' }}>Sales Role</label>
            <select id="create-sales-role" aria-label="New user sales role" value={createSalesRole} onChange={e => setCreateSalesRole(e.target.value)} style={modalInputStyle}>
              <option value="">—</option><option value="rep">Rep</option><option value="inside_sales">Inside Sales</option><option value="sales_manager">Sales Manager</option><option value="sales_ops">Sales Ops</option><option value="sales_admin">Sales Admin</option><option value="auditor">Auditor</option>
            </select>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '18px', color: 'var(--neutral-700)', fontSize: '0.85rem' }}>
              <input type="checkbox" aria-label="Create active" checked={createActive} onChange={e => setCreateActive(e.target.checked)} />
              Create active
            </label>
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <ActionButton variant="quiet" aria-label="Cancel adding user" disabled={actionLoading !== null} onClick={() => setAddingUser(false)}>Cancel</ActionButton>
              <ActionButton variant="primary" busy={actionLoading === 'create-user'} aria-label="Create user" onClick={saveCreate} disabled={!createUsername.trim() || createPassword.length < 12 || actionLoading === 'create-user'}>Create User</ActionButton>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {/* Reset Password Modal (portaled to <body>) */}
      {resetUser && createPortal(
        <div data-ui="admin-dialog" ref={dialogRef} tabIndex={-1} style={modalOverlayStyle} role="dialog" aria-modal="true" aria-label={`Reset password for ${resetUser.username}`}>
          <div style={{ background: 'var(--neutral-0)', borderRadius: 'var(--radius)', padding: '24px', width: '420px', maxWidth: '90vw', maxHeight: 'calc(100dvh - 32px)', overflowY: 'auto', boxShadow: 'var(--shadow-raised)' }}>
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.1rem', color: 'var(--ink)' }}>Reset Password — {resetUser.username}</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--neutral-500)', margin: '0 0 16px 0' }}>
              Set a new password for this account. The password policy is enforced.
            </p>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--neutral-700)', display: 'block', marginBottom: '4px' }} htmlFor="new-password">New Password</label>
            <input id="new-password" type="password" aria-label="New password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              style={modalInputStyle}
            />
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <ActionButton variant="quiet" aria-label="Cancel password reset"
                disabled={actionLoading !== null} onClick={() => setResetUser(null)}
              >
                Cancel
              </ActionButton>
              <ActionButton variant="primary" busy={actionLoading === `reset-${resetUser.id}`} aria-label="Confirm password reset"
                onClick={saveReset}
                disabled={!newPassword || actionLoading === `reset-${resetUser.id}`}
              >
                Reset Password
              </ActionButton>
            </div>
          </div>
        </div>,
        document.body
      )}
      <ConfirmDialog
        open={pendingConfirm !== null}
        title={pendingConfirm?.kind === 'delete'
          ? `Delete user "${pendingConfirm.user.username}"?`
          : pendingConfirm ? `${pendingConfirm.active ? 'Activate' : 'Deactivate'} account "${pendingConfirm.user.username}"?` : ''}
        consequence={pendingConfirm?.kind === 'delete'
          ? 'This removes the account and its customer access.'
          : pendingConfirm?.kind === 'active' && !pendingConfirm.active
            ? 'The user will no longer be able to sign in until the account is activated again.'
            : 'The user will be able to sign in.'}
        confirmLabel={pendingConfirm?.kind === 'delete' ? 'Delete user' : pendingConfirm?.kind === 'active' && pendingConfirm.active ? 'Activate' : 'Deactivate'}
        confirmVariant={pendingConfirm?.kind === 'active' && pendingConfirm.active ? 'primary' : 'danger'}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          const action = pendingConfirm;
          setPendingConfirm(null);
          if (!action) return;
          if (action.kind === 'delete') void performDelete(action.user);
          else void performSetActive(action.user, action.active);
        }}
      />
    </div>
  );
}
export default AdminPage;
