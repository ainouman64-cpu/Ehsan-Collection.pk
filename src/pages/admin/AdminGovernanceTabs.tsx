import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCheck,
  DatabaseBackup,
  Download,
  Edit3,
  History,
  KeyRound,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { apiRequest, getAdminToken } from '../../lib/api';
import { formatShortDate } from '../../lib/format';
import type {
  ActivityLog,
  AdminNotification,
  AdminPermissionMatrix,
  AdminRoleName,
  BackupRecord,
  LoginAttemptRecord,
  NotificationPrefs,
  PermissionAction,
  PermissionModule,
  PublicUser,
  SecuritySettings,
} from '../../types';
import { CARD_CLS, downloadCsv, formatBytes, INPUT_CLS, SUBCARD_CLS, TH_CLS } from './adminUtils';

export interface AdminStaffUser extends PublicUser {
  adminRole: AdminRoleName;
  effectivePermissions: AdminPermissionMatrix;
}

export interface RolesCatalog {
  roles: AdminRoleName[];
  modules: PermissionModule[];
  actions: PermissionAction[];
  defaultRolePermissions: Record<AdminRoleName, AdminPermissionMatrix>;
  rolePermissionsOverrides?: Partial<Record<AdminRoleName, Partial<AdminPermissionMatrix>>>;
}

// ============================================================================
// 1. ADMIN USERS & ROLE PERMISSIONS (RBAC) TAB
// ============================================================================
export function AdminUsersTab({
  staffUsers,
  rolesCatalog,
  currentAdminId,
  currentAdminRole,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  onRefresh,
  onNotify,
}: {
  staffUsers: AdminStaffUser[];
  rolesCatalog: RolesCatalog | null;
  currentAdminId: string;
  currentAdminRole: AdminRoleName;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [editing, setEditing] = useState<{
    id?: string;
    name: string;
    email: string;
    phone: string;
    password: string;
    adminRole: AdminRoleName;
    isActive: boolean;
    permissions: AdminPermissionMatrix;
  } | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<AdminStaffUser | null>(null);

  const openCreate = () => {
    const defaultRole: AdminRoleName = 'Store Manager';
    const defaultMatrix =
      rolesCatalog?.defaultRolePermissions[defaultRole] || ({} as AdminPermissionMatrix);
    setIsNew(true);
    setEditing({
      name: '',
      email: '',
      phone: '',
      password: '',
      adminRole: defaultRole,
      isActive: true,
      permissions: JSON.parse(JSON.stringify(defaultMatrix)),
    });
  };

  const openEdit = (u: AdminStaffUser) => {
    setIsNew(false);
    setEditing({
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone || '',
      password: '',
      adminRole: u.adminRole || 'Super Admin',
      isActive: u.isActive !== false,
      permissions: JSON.parse(JSON.stringify(u.effectivePermissions || {})),
    });
  };

  const applyRoleDefaults = (role: AdminRoleName) => {
    if (!editing || !rolesCatalog) return;
    const matrix = rolesCatalog.defaultRolePermissions[role] || ({} as AdminPermissionMatrix);
    setEditing({
      ...editing,
      adminRole: role,
      permissions: JSON.parse(JSON.stringify(matrix)),
    });
  };

  const togglePerm = (mod: PermissionModule, action: PermissionAction) => {
    if (!editing) return;
    const cur = editing.permissions[mod] || [];
    const next = cur.includes(action) ? cur.filter((a) => a !== action) : [...cur, action];
    setEditing({
      ...editing,
      permissions: { ...editing.permissions, [mod]: next },
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: editing.name,
        email: editing.email,
        phone: editing.phone,
        adminRole: editing.adminRole,
        isActive: editing.isActive,
        permissions: editing.permissions,
      };
      if (editing.password) payload.password = editing.password;

      if (isNew) {
        await apiRequest('/api/admin/users', {
          method: 'POST',
          authMode: 'admin',
          body: JSON.stringify(payload),
        });
        onNotify(`Staff administrator ${editing.email} created.`);
      } else {
        await apiRequest(`/api/admin/users/${editing.id}`, {
          method: 'PUT',
          authMode: 'admin',
          body: JSON.stringify(payload),
        });
        onNotify(`Updated permissions for ${editing.email}.`);
      }
      setEditing(null);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const executeDelete = async () => {
    if (!deleting) return;
    try {
      await apiRequest(`/api/admin/users/${deleting.id}`, {
        method: 'DELETE',
        authMode: 'admin',
      });
      onNotify(`Removed staff account ${deleting.email}.`, 'info');
      setDeleting(null);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#35180F]/65 dark:text-[#F8E8C8]/65">
          Enterprise Role-Based Access Control across {rolesCatalog?.roles.length || 8} roles and{' '}
          {rolesCatalog?.modules.length || 19} modules.
        </p>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="px-5 py-2.5 bg-[#650B19] hover:bg-[#4A0712] text-[#F8E8C8] rounded-lg text-xs font-semibold inline-flex items-center gap-2"
          >
            <UserPlus className="w-4 h-4" /> ADD ADMIN STAFF
          </button>
        )}
      </div>

      <div className={`${CARD_CLS} overflow-x-auto`}>
        <table className="w-full text-left text-sm">
          <thead className={TH_CLS}>
            <tr>
              <th className="py-3.5 px-4">Staff Member</th>
              <th className="py-3.5 px-4">Role</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4">Last Login</th>
              <th className="py-3.5 px-4 text-right">Modules Enabled</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#35180F]/10 dark:divide-[#C99A35]/15">
            {staffUsers.map((u) => {
              const modCount = Object.values(u.effectivePermissions || {}).filter(
                (arr) => Array.isArray(arr) && arr.length > 0,
              ).length;
              return (
                <tr key={u.id} className="hover:bg-[#FFF5E4]/60 dark:hover:bg-[#140E0D]/70">
                  <td className="py-3 px-4">
                    <p className="font-medium">
                      {u.name}{' '}
                      {u.id === currentAdminId && (
                        <span className="text-[10px] font-mono text-[#C99A35]">(You)</span>
                      )}
                    </p>
                    <p className="text-xs text-[#35180F]/60 dark:text-[#F8E8C8]/60">{u.email}</p>
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2.5 py-0.5 rounded border border-[#C99A35]/40 bg-[#FFF5E4] dark:bg-[#140E0D] text-xs font-semibold">
                      {u.adminRole}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    {u.isActive !== false ? (
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">Active</span>
                    ) : (
                      <span className="text-red-600 font-semibold">Deactivated</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#35180F]/65 dark:text-[#F8E8C8]/65">
                    {u.lastLoginAt ? formatShortDate(u.lastLoginAt) : 'Never'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                    {modCount} / {rolesCatalog?.modules.length || 19}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openEdit(u)}
                          className="p-1.5 text-[#35180F]/70 dark:text-[#F8E8C8]/75 hover:text-[#650B19]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && u.id !== currentAdminId && (
                        <button
                          type="button"
                          onClick={() => setDeleting(u)}
                          className="p-1.5 text-[#35180F]/45 dark:text-[#F8E8C8]/45 hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Create / Edit Staff + RBAC Matrix Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSave}
            className={`${CARD_CLS} max-w-4xl w-full p-6 sm:p-7 space-y-5 max-h-[92vh] overflow-y-auto`}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#35180F]/10 dark:border-[#C99A35]/20">
              <h3 className="font-serif text-2xl font-semibold">
                {isNew ? 'Add Staff Administrator' : `Manage ${editing.name}`}
              </h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-medium mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Email *</label>
                <input
                  type="email"
                  required
                  disabled={!isNew}
                  value={editing.email}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                  className={`${INPUT_CLS} disabled:opacity-60`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">
                  {isNew ? 'Password (min 8 chars) *' : 'Reset Password (optional)'}
                </label>
                <input
                  type="password"
                  required={isNew}
                  minLength={isNew || editing.password ? 8 : undefined}
                  value={editing.password}
                  onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                  placeholder={isNew ? 'Minimum 8 characters' : 'Leave blank to keep'}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Role Preset</label>
                <select
                  value={editing.adminRole}
                  onChange={(e) => applyRoleDefaults(e.target.value as AdminRoleName)}
                  className={INPUT_CLS}
                >
                  {(rolesCatalog?.roles || []).map((role) => (
                    <option
                      key={role}
                      value={role}
                      disabled={role === 'Super Admin' && currentAdminRole !== 'Super Admin'}
                    >
                      {role}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between flex-wrap gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.isActive}
                  onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })}
                  className="accent-[#650B19]"
                />
                Account Active (Allowed to sign in)
              </label>
              <button
                type="button"
                onClick={() => applyRoleDefaults(editing.adminRole)}
                className="text-xs font-semibold text-[#650B19] dark:text-[#C99A35] hover:underline"
              >
                Reset Matrix to {editing.adminRole} Defaults
              </button>
            </div>

            {/* Granular Permission Matrix */}
            {rolesCatalog && (
              <div className={`${SUBCARD_CLS} p-4 space-y-2 overflow-x-auto`}>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#650B19] dark:text-[#C99A35]">
                  Granular Module Permission Matrix
                </p>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#35180F]/15 dark:border-[#C99A35]/20">
                      <th className="py-2 pr-3">Module</th>
                      {rolesCatalog.actions.map((act) => (
                        <th key={act} className="py-2 px-2 text-center capitalize">
                          {act}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#35180F]/10 dark:divide-[#C99A35]/15">
                    {rolesCatalog.modules.map((mod) => (
                      <tr key={mod}>
                        <td className="py-2 pr-3 font-medium capitalize">{mod}</td>
                        {rolesCatalog.actions.map((act) => {
                          const checked = Boolean(editing.permissions[mod]?.includes(act));
                          return (
                            <td key={act} className="py-2 px-2 text-center">
                              <input
                                type="checkbox"
                                aria-label={`${mod} ${act}`}
                                checked={checked}
                                onChange={() => togglePerm(mod, act)}
                                className="accent-[#650B19]"
                              />
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2 border-t border-[#35180F]/10 dark:border-[#C99A35]/20">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2 bg-[#650B19] text-[#F8E8C8] rounded-lg text-xs font-semibold"
              >
                {saving ? 'SAVING...' : 'SAVE STAFF MEMBER'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleting && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setDeleting(null)}
        >
          <div className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`} onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif text-2xl font-semibold">Remove Staff Account</h3>
            <p className="text-sm">
              Permanently revoke admin access for <strong>{deleting.name}</strong> ({deleting.email})?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleting(null)}
                className="px-4 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeDelete}
                className="px-5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold"
              >
                REMOVE ACCESS
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. NOTIFICATION CENTER TAB
// ============================================================================
export function AdminNotificationsTab({
  notifications,
  prefs,
  canEdit = true,
  onNavigateTab,
  onRefresh,
  onNotify,
}: {
  notifications: AdminNotification[];
  prefs: NotificationPrefs;
  canEdit?: boolean;
  onNavigateTab: (tab: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const filtered = notifications.filter((n) => {
    if (filter === 'unread' && n.read) return false;
    if (typeFilter !== 'all' && n.type !== typeFilter) return false;
    return true;
  });

  const markRead = async (id: string, read: boolean) => {
    try {
      await apiRequest(`/api/admin/notifications/${id}/read`, {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({ read }),
      });
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    }
  };

  const markAllRead = async () => {
    try {
      await apiRequest('/api/admin/notifications/read-all', { method: 'POST', authMode: 'admin' });
      onNotify('All notifications marked read.', 'info');
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    }
  };

  const clearNotifications = async (scope: 'read' | 'all') => {
    try {
      await apiRequest(`/api/admin/notifications?scope=${scope}`, {
        method: 'DELETE',
        authMode: 'admin',
      });
      setConfirmClearAll(false);
      onNotify(scope === 'all' ? 'Notification center cleared.' : 'Cleared read notifications.', 'info');
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    }
  };

  const updatePref = async (key: keyof NotificationPrefs, value: boolean) => {
    try {
      await apiRequest('/api/admin/notifications/prefs', {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({ [key]: value }),
      });
      await onRefresh();
      onNotify('Alert preference updated.', 'info');
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-8 space-y-4">
        <div className={`${CARD_CLS} p-4 flex flex-wrap items-center justify-between gap-3`}>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                filter === 'all' ? 'bg-[#C69A43] text-[#111111] border-[#C69A43] font-semibold' : 'border-[#EAE7E1]'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                filter === 'unread' ? 'bg-[#C69A43] text-[#111111] border-[#C69A43] font-semibold' : 'border-[#EAE7E1]'
              }`}
            >
              Unread ({notifications.filter((n) => !n.read).length})
            </button>
            <select
              aria-label="Filter notification type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className={`${INPUT_CLS} w-auto text-xs`}
            >
              <option value="all">All Event Types</option>
              <option value="order">Orders</option>
              <option value="low_stock">Low Stock</option>
              <option value="out_of_stock">Out of Stock</option>
              <option value="customer">Customers</option>
              <option value="inquiry">Inquiries</option>
              <option value="review">Reviews</option>
              <option value="payment">Payments</option>
              <option value="security">Security</option>
            </select>
          </div>

          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={markAllRead}
                className="px-3 py-1.5 rounded-lg border border-[#EAE7E1] text-xs font-medium inline-flex items-center gap-1 hover:border-[#C69A43]"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Mark All Read
              </button>
              <button
                type="button"
                onClick={() => clearNotifications('read')}
                className="px-3 py-1.5 rounded-lg border border-[#EAE7E1] text-xs font-medium hover:border-[#C69A43]"
              >
                Clear Read
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="px-3 py-1.5 rounded-lg text-red-600 border border-red-300 text-xs font-medium"
              >
                Clear All
              </button>
            </div>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className={`${CARD_CLS} p-12 text-center text-sm text-[#111111]/60`}>
            No alerts in this view.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((n) => (
              <div
                key={n.id}
                className={`${CARD_CLS} p-4 flex items-start justify-between gap-4 ${
                  n.read ? 'opacity-80' : 'border-[#C69A43]'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Bell className={`w-3.5 h-3.5 ${n.read ? 'text-[#111111]/40' : 'text-[#C69A43]'}`} />
                    <span className="text-sm font-semibold">{n.title}</span>
                    {!n.read && (
                      <span className="text-[10px] font-mono uppercase text-[#9E741E] font-bold">
                        Unread
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#111111]/80">{n.message}</p>
                  <p className="text-[11px] text-[#111111]/55">
                    {formatShortDate(n.createdAt)} · {n.type.replace('_', ' ')}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {n.linkTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab(n.linkTab!)}
                      className="px-2.5 py-1 rounded bg-[#F8F5EF] border border-[#EAE7E1] text-xs font-medium hover:border-[#C69A43]"
                    >
                      Open
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => markRead(n.id, !n.read)}
                      title={n.read ? 'Mark Unread' : 'Mark Read'}
                      className="p-1.5 rounded border border-[#35180F]/15 dark:border-[#C99A35]/25 text-xs"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Preferences Sidebar */}
      <div className="lg:col-span-4">
        <div className={`${CARD_CLS} p-5 space-y-4`}>
          <h3 className="font-serif text-xl font-semibold">Alert Trigger Rules</h3>
          <p className="text-xs text-[#35180F]/65 dark:text-[#F8E8C8]/65">
            Configure which store events generate automated alerts in the Executive Notification Center.
          </p>
          <div className="space-y-3 text-xs">
            {(
              [
                { key: 'onNewOrder', label: 'New Orders Placed' },
                { key: 'onLowStock', label: 'Low & Out-of-Stock Alerts' },
                { key: 'onNewInquiry', label: 'Client Concierge Inquiries' },
                { key: 'onNewReview', label: 'New Customer Reviews' },
                { key: 'onNewCustomer', label: 'Customer Registrations' },
                { key: 'onSecurityEvent', label: 'Security & Login Lockouts' },
              ] as { key: keyof NotificationPrefs; label: string }[]
            ).map((item) => (
              <label key={item.key} className="flex items-center justify-between py-1.5 cursor-pointer">
                <span className="font-medium">{item.label}</span>
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={Boolean(prefs[item.key])}
                  onChange={(e) => updatePref(item.key, e.target.checked)}
                  className="accent-[#650B19]"
                />
              </label>
            ))}
          </div>
        </div>
      </div>

      {confirmClearAll && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setConfirmClearAll(false)}
        >
          <div className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`} onClick={(e) => e.stopPropagation()}>
            <h3 className="font-serif text-2xl font-semibold">Clear All Notifications?</h3>
            <p className="text-sm">This removes all read and unread notifications from the inbox.</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="px-4 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => clearNotifications('all')}
                className="px-5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold"
              >
                CLEAR ALL
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. IMMUTABLE ACTIVITY LOGS TAB
// ============================================================================
export function AdminActivityLogsTab({ logs }: { logs: ActivityLog[] }) {
  const [modFilter, setModFilter] = useState('all');
  const [resFilter, setResFilter] = useState('all');
  const [search, setSearch] = useState('');

  const modules = useMemo(() => Array.from(new Set(logs.map((l) => l.module))).sort(), [logs]);

  const filtered = logs.filter((l) => {
    if (modFilter !== 'all' && l.module !== modFilter) return false;
    if (resFilter !== 'all' && l.result !== resFilter) return false;
    const q = search.trim().toLowerCase();
    return (
      !q ||
      l.actorEmail.toLowerCase().includes(q) ||
      l.action.toLowerCase().includes(q) ||
      l.summary.toLowerCase().includes(q)
    );
  });

  const exportLogsCsv = () => {
    downloadCsv(
      `ehsan-activity-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Timestamp', 'Actor', 'Role', 'Module', 'Action', 'Result', 'Summary'],
      filtered.map((l) => [l.createdAt, l.actorEmail, l.actorRole, l.module, l.action, l.result, l.summary]),
    );
  };

  return (
    <div className="space-y-5">
      <div className={`${CARD_CLS} p-4 flex flex-wrap items-center justify-between gap-3`}>
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-[#35180F]/40 dark:text-[#F8E8C8]/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actor, action, summary..."
              className={`${INPUT_CLS} pl-9`}
            />
          </div>
          <select
            aria-label="Filter by module"
            value={modFilter}
            onChange={(e) => setModFilter(e.target.value)}
            className={`${INPUT_CLS} w-auto text-xs`}
          >
            <option value="all">All Modules</option>
            {modules.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by result"
            value={resFilter}
            onChange={(e) => setResFilter(e.target.value)}
            className={`${INPUT_CLS} w-auto text-xs`}
          >
            <option value="all">All Results</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="FAILURE">FAILURE</option>
            <option value="DENIED">DENIED</option>
          </select>
        </div>

        <button
          type="button"
          onClick={exportLogsCsv}
          className="px-4 py-2 rounded-lg bg-[#111111] hover:bg-[#222222] text-[#C69A43] text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" /> Export Audit CSV
        </button>
      </div>

      <div className={`${CARD_CLS} overflow-x-auto`}>
        <table className="w-full text-left text-xs">
          <thead className={TH_CLS}>
            <tr>
              <th className="py-3 px-4">Timestamp</th>
              <th className="py-3 px-4">Actor</th>
              <th className="py-3 px-4">Module</th>
              <th className="py-3 px-4">Action</th>
              <th className="py-3 px-4">Result</th>
              <th className="py-3 px-4">Summary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE7E1]">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-[#111111]/60">
                  No audit events match your filter.
                </td>
              </tr>
            ) : (
              filtered.map((l) => (
                <tr key={l.id} className="hover:bg-[#F8F5EF]/60">
                  <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                    {l.createdAt.replace('T', ' ').slice(0, 19)}
                  </td>
                  <td className="py-2.5 px-4">
                    <span className="font-medium block">{l.actorEmail}</span>
                    <span className="text-[10px] text-[#111111]/55">{l.actorRole}</span>
                  </td>
                  <td className="py-2.5 px-4 capitalize font-medium">{l.module}</td>
                  <td className="py-2.5 px-4 font-mono">{l.action}</td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded font-semibold ${
                        l.result === 'SUCCESS'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {l.result}
                    </span>
                  </td>
                  <td className="py-2.5 px-4">{l.summary}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// 4. SECURITY CENTER TAB
// ============================================================================
export function AdminSecurityTab({
  security,
  loginHistory,
  activeAdmins,
  canManage = true,
  onRefresh,
  onNotify,
}: {
  security: SecuritySettings;
  loginHistory: LoginAttemptRecord[];
  activeAdmins: number;
  canManage?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [form, setForm] = useState<SecuritySettings>(security);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(security);
  }, [security]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/admin/security', {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify(form),
      });
      await onRefresh();
      onNotify('Security & session lockout policies updated.');
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={`${CARD_CLS} p-5 flex items-center gap-3`}>
          <ShieldCheck className="w-8 h-8 text-[#C69A43]" />
          <div>
            <p className="text-xs text-[#111111]/60">Single Store Owner</p>
            <p className="text-2xl font-semibold tabular-nums text-[#111111]">{activeAdmins || 1} (Locked)</p>
          </div>
        </div>
        <div className={`${CARD_CLS} p-5 flex items-center gap-3`}>
          <KeyRound className="w-8 h-8 text-[#C69A43]" />
          <div>
            <p className="text-xs text-[#111111]/60">Lockout Threshold</p>
            <p className="text-2xl font-semibold tabular-nums text-[#111111]">{form.maxFailedLogins} attempts</p>
          </div>
        </div>
        <div className={`${CARD_CLS} p-5 flex items-center gap-3`}>
          <History className="w-8 h-8 text-[#C69A43]" />
          <div>
            <p className="text-xs text-[#111111]/60">Session Timeout</p>
            <p className="text-2xl font-semibold tabular-nums text-[#111111]">{form.sessionTtlHours} hrs</p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSave} className={`${CARD_CLS} p-6 space-y-4 max-w-3xl`}>
        <h3 className="font-serif text-xl font-semibold">Authentication &amp; Lockout Policy</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Session Lifetime (Hours)</label>
            <input
              type="number"
              min={1}
              max={720}
              value={form.sessionTtlHours}
              onChange={(e) => setForm({ ...form, sessionTtlHours: Number(e.target.value) })}
              className={`${INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Max Failed Logins Before Lock</label>
            <input
              type="number"
              min={3}
              max={20}
              value={form.maxFailedLogins}
              onChange={(e) => setForm({ ...form, maxFailedLogins: Number(e.target.value) })}
              className={`${INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Lockout Duration (Minutes)</label>
            <input
              type="number"
              min={1}
              max={120}
              value={form.lockoutMinutes}
              onChange={(e) => setForm({ ...form, lockoutMinutes: Number(e.target.value) })}
              className={`${INPUT_CLS} tabular-nums`}
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={form.requireStrongPasswords}
            onChange={(e) => setForm({ ...form, requireStrongPasswords: e.target.checked })}
            className="accent-[#111111]"
          />
          Enforce Strong Access Codes (minimum 10 characters with letters &amp; numbers)
        </label>

        {canManage && (
          <div>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-[#111111] hover:bg-[#222222] text-[#C69A43] rounded-lg text-xs font-semibold"
            >
              {saving ? 'SAVING POLICY...' : 'SAVE SECURITY POLICY'}
            </button>
          </div>
        )}
      </form>

      {/* Login History Table */}
      <div className={`${CARD_CLS} overflow-x-auto`}>
        <div className="px-5 py-4 border-b border-[#EAE7E1]">
          <h3 className="font-serif text-xl font-semibold">Recent Owner Login Attempts</h3>
        </div>
        <table className="w-full text-left text-xs">
          <thead className={TH_CLS}>
            <tr>
              <th className="py-3 px-4">Timestamp</th>
              <th className="py-3 px-4">Email</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">IP Address</th>
              <th className="py-3 px-4">Reason / Client</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE7E1]">
            {loginHistory.map((h) => (
              <tr key={h.id}>
                <td className="py-2.5 px-4 font-mono whitespace-nowrap">
                  {h.createdAt.replace('T', ' ').slice(0, 19)}
                </td>
                <td className="py-2.5 px-4 font-medium">{h.email}</td>
                <td className="py-2.5 px-4">
                  <span
                    className={`px-2 py-0.5 rounded font-semibold ${
                      h.status === 'SUCCESS'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-red-50 text-red-700'
                    }`}
                  >
                    {h.status}
                  </span>
                </td>
                <td className="py-2.5 px-4 font-mono">{h.ip}</td>
                <td className="py-2.5 px-4 truncate max-w-xs">{h.reason || h.userAgent}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// 5. BACKUP & RESTORE TAB
// ============================================================================
export function AdminBackupsTab({
  backups,
  isSuperAdmin,
  canCreate = true,
  canExport = true,
  onRefresh,
  onNotify,
}: {
  backups: BackupRecord[];
  isSuperAdmin: boolean;
  canCreate?: boolean;
  canExport?: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [creating, setCreating] = useState(false);
  const [verifyingId, setVerifyingId] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<BackupRecord | null>(null);
  const [confirmWord, setConfirmWord] = useState('');
  const [restoring, setRestoring] = useState(false);

  const createSnapshot = async () => {
    setCreating(true);
    try {
      const res = await apiRequest<{ backup: BackupRecord }>('/api/admin/backups', {
        method: 'POST',
        authMode: 'admin',
      });
      onNotify(`Backup snapshot created: ${res.backup.filename}`);
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setCreating(false);
    }
  };

  const verifyBackup = async (id: string) => {
    setVerifyingId(id);
    try {
      await apiRequest(`/api/admin/backups/${id}/verify`, {
        method: 'POST',
        authMode: 'admin',
      });
      onNotify('SHA-256 checksum verified: Snapshot is authentic and intact.');
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setVerifyingId('');
    }
  };

  const downloadBackup = async (b: BackupRecord) => {
    try {
      const token = getAdminToken();
      const res = await fetch(`/api/admin/backups/${b.id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = b.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    }
  };

  const executeRestore = async () => {
    if (!restoreTarget || confirmWord !== 'RESTORE') return;
    setRestoring(true);
    try {
      const res = await apiRequest<{ message: string; safetyBackup: BackupRecord }>(
        `/api/admin/backups/${restoreTarget.id}/restore`,
        {
          method: 'POST',
          authMode: 'admin',
        },
      );
      onNotify(res.message);
      setRestoreTarget(null);
      setConfirmWord('');
      await onRefresh();
    } catch (err: unknown) {
      onNotify((err as Error).message, 'error');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className={`${CARD_CLS} p-5 flex flex-wrap items-center justify-between gap-4`}>
        <div>
          <h3 className="font-serif text-xl font-semibold">Database Snapshot &amp; Disaster Recovery</h3>
          <p className="text-xs text-[#35180F]/65 dark:text-[#F8E8C8]/65">
            Creates SHA-256 verified full JSON database snapshots. Restoring creates an automatic pre-restore safety snapshot first.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            disabled={creating}
            onClick={createSnapshot}
            className="px-5 py-2.5 bg-[#111111] hover:bg-[#222222] text-[#C69A43] rounded-lg text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60"
          >
            <DatabaseBackup className="w-4 h-4" />
            {creating ? 'CREATING SNAPSHOT...' : 'CREATE FULL BACKUP'}
          </button>
        )}
      </div>

      <div className={`${CARD_CLS} overflow-x-auto`}>
        <table className="w-full text-left text-xs">
          <thead className={TH_CLS}>
            <tr>
              <th className="py-3.5 px-4">Snapshot File</th>
              <th className="py-3.5 px-4">Type</th>
              <th className="py-3.5 px-4">Status</th>
              <th className="py-3.5 px-4">Records</th>
              <th className="py-3.5 px-4">Size</th>
              <th className="py-3.5 px-4">SHA-256</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE7E1]">
            {backups.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-[#111111]/60">
                  No snapshots created yet. Click &ldquo;CREATE FULL BACKUP&rdquo; above to generate your first snapshot.
                </td>
              </tr>
            ) : (
              backups.map((b) => (
                <tr key={b.id} className="hover:bg-[#F8F5EF]/60">
                  <td className="py-3 px-4">
                    <span className="font-mono font-semibold block">{b.filename}</span>
                    <span className="text-[11px] text-[#111111]/60">
                      {formatShortDate(b.createdAt)} · by {b.createdBy}
                    </span>
                  </td>
                  <td className="py-3 px-4 capitalize">{b.type}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded font-semibold ${
                        b.status === 'VERIFIED'
                          ? 'bg-emerald-50 text-emerald-700'
                          : b.status === 'FAILED'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-[#F8F5EF] text-[#111111]'
                      }`}
                    >
                      {b.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 tabular-nums">
                    {b.counts.products} prod · {b.counts.orders} ord · {b.counts.customers} cust
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums">{formatBytes(b.sizeBytes)}</td>
                  <td className="py-3 px-4 font-mono text-[11px]">{b.checksum.slice(0, 12)}…</td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={verifyingId === b.id}
                        onClick={() => verifyBackup(b.id)}
                        className="px-2.5 py-1 rounded border border-[#EAE7E1] font-medium hover:border-[#C69A43]"
                      >
                        {verifyingId === b.id ? '...' : 'Verify'}
                      </button>
                      {canExport && (
                        <button
                          type="button"
                          onClick={() => downloadBackup(b)}
                          className="px-2.5 py-1 rounded border border-[#EAE7E1] font-medium inline-flex items-center gap-1 hover:border-[#C69A43]"
                        >
                          <Download className="w-3 h-3" /> JSON
                        </button>
                      )}
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setRestoreTarget(b);
                            setConfirmWord('');
                          }}
                          className="px-2.5 py-1 rounded bg-amber-700 text-white font-semibold inline-flex items-center gap-1 hover:bg-amber-800"
                        >
                          <RotateCcw className="w-3 h-3" /> Restore
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Super Admin Destructive Restore Confirmation */}
      {restoreTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
          onClick={() => !restoring && setRestoreTarget(null)}
        >
          <div className={`${CARD_CLS} max-w-md w-full p-6 space-y-4`} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
              <ShieldAlert className="w-5 h-5" />
              <h3 className="font-serif text-2xl font-semibold">Confirm Database Restore</h3>
            </div>
            <p className="text-xs leading-relaxed text-[#35180F]/80 dark:text-[#F8E8C8]/80">
              Restoring <strong>{restoreTarget.filename}</strong> will replace all live products, orders, categories, settings, and users with the state from{' '}
              {formatShortDate(restoreTarget.createdAt)}. A pre-restore safety snapshot of the current database will be saved automatically.
            </p>
            <div>
              <label className="block text-xs font-semibold mb-1">Type RESTORE to confirm</label>
              <input
                type="text"
                value={confirmWord}
                onChange={(e) => setConfirmWord(e.target.value)}
                placeholder="RESTORE"
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={restoring}
                onClick={() => setRestoreTarget(null)}
                className="px-4 py-2 rounded-lg border border-[#35180F]/20 dark:border-[#C99A35]/30 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={restoring || confirmWord !== 'RESTORE'}
                onClick={executeRestore}
                className="px-5 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold disabled:opacity-40"
              >
                {restoring ? 'RESTORING...' : 'EXECUTE RESTORE'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. ROLES & PERMISSIONS MATRIX TAB
// ============================================================================
export function AdminRolesTab({
  currentAdminEmail,
  onRefresh,
  onNotify,
}: {
  currentAdminEmail: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}) {
  const [catalog, setCatalog] = useState<RolesCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selectedRole, setSelectedRole] = useState<AdminRoleName>('Store Manager');
  const [draftMatrix, setDraftMatrix] = useState<Partial<AdminPermissionMatrix>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const buildEffectiveMatrix = (data: RolesCatalog, role: AdminRoleName): Partial<AdminPermissionMatrix> => {
    const base = data.defaultRolePermissions?.[role] || ({} as AdminPermissionMatrix);
    const over = data.rolePermissionsOverrides?.[role] || {};
    const merged: Partial<AdminPermissionMatrix> = {};
    for (const mod of data.modules) {
      merged[mod] = [...(over[mod] ?? base[mod] ?? [])];
    }
    return merged;
  };

  const fetchRoles = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await apiRequest<RolesCatalog>('/api/admin/roles', { authMode: 'admin' });
      setCatalog(data);
      setDraftMatrix(buildEffectiveMatrix(data, selectedRole));
    } catch (err: unknown) {
      setLoadError((err as Error).message || 'Unable to load roles & permissions catalog.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRoles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectRole = (role: AdminRoleName) => {
    setSelectedRole(role);
    setSaveError('');
    if (catalog) {
      setDraftMatrix(buildEffectiveMatrix(catalog, role));
    }
  };

  const togglePermission = (mod: PermissionModule, act: PermissionAction) => {
    if (selectedRole === 'Super Admin') return;
    setDraftMatrix((prev) => {
      const current = prev[mod] || [];
      const next = current.includes(act) ? current.filter((a) => a !== act) : [...current, act];
      return { ...prev, [mod]: next };
    });
  };

  const handleResetToDefaults = () => {
    if (!catalog || selectedRole === 'Super Admin') return;
    const base = catalog.defaultRolePermissions?.[selectedRole] || ({} as AdminPermissionMatrix);
    const reset: Partial<AdminPermissionMatrix> = {};
    for (const mod of catalog.modules) {
      reset[mod] = [...(base[mod] || [])];
    }
    setDraftMatrix(reset);
    setSaveError('');
  };

  const handleSaveRole = async () => {
    if (saving || selectedRole === 'Super Admin') return;
    setSaving(true);
    setSaveError('');
    try {
      const res = await apiRequest<{
        roleName: AdminRoleName;
        rolePermissionsOverrides: Partial<Record<AdminRoleName, Partial<AdminPermissionMatrix>>>;
      }>(`/api/admin/roles/${encodeURIComponent(selectedRole)}`, {
        method: 'PUT',
        authMode: 'admin',
        body: JSON.stringify({ permissions: draftMatrix }),
      });
      setCatalog((prev) =>
        prev ? { ...prev, rolePermissionsOverrides: res.rolePermissionsOverrides } : prev,
      );
      await onRefresh();
      onNotify(`Saved permissions template for ${selectedRole}.`);
    } catch (err: unknown) {
      const msg = (err as Error).message || 'Failed to save role permissions.';
      setSaveError(msg);
      onNotify(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className={`${CARD_CLS} p-12 flex flex-col items-center justify-center gap-3`}>
        <Loader2 className="w-6 h-6 animate-spin text-[#C69A43]" />
        <p className="text-xs text-[#6E5636]">Loading enterprise roles &amp; permissions matrix...</p>
      </div>
    );
  }

  if (loadError || !catalog) {
    return (
      <div className={`${CARD_CLS} p-6 border-rose-200 bg-rose-50/70 space-y-3`}>
        <div className="flex items-center gap-2 text-rose-700 text-sm font-semibold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{loadError || 'Roles catalog unavailable.'}</span>
        </div>
        <button
          type="button"
          onClick={fetchRoles}
          className="px-4 py-2 rounded-lg bg-[#111111] text-[#D4AF37] text-xs font-semibold cursor-pointer"
        >
          Retry Loading Roles
        </button>
      </div>
    );
  }

  const isSuper = selectedRole === 'Super Admin';
  const hasOverride = Boolean(catalog.rolePermissionsOverrides?.[selectedRole]);

  return (
    <div className="space-y-5">
      {/* Owner Authority Banner */}
      <div className={`${CARD_CLS} p-5 flex flex-wrap items-center justify-between gap-4`}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#111111] text-[#D4AF37] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-serif text-xl font-semibold text-[#111111]">
                User Roles &amp; Permissions Matrix
              </h3>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#111111] text-[#D4AF37] text-[10px] font-bold uppercase tracking-wider">
                Single Store Owner: Super Admin
              </span>
            </div>
            <p className="text-xs text-[#6E5636] mt-0.5">
              Active Owner: <strong className="text-[#111111]">{currentAdminEmail}</strong> (unrestricted access). Customize default permission templates across all{' '}
              {catalog.roles.length} roles and {catalog.modules.length} modules.
            </p>
          </div>
        </div>
      </div>

      {/* Role Selector Pills */}
      <div className={`${CARD_CLS} p-3 flex flex-wrap gap-2`}>
        {catalog.roles.map((role) => {
          const active = selectedRole === role;
          const overridden = Boolean(catalog.rolePermissionsOverrides?.[role]);
          return (
            <button
              key={role}
              type="button"
              onClick={() => handleSelectRole(role)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition inline-flex items-center gap-2 cursor-pointer ${
                active
                  ? 'bg-[#111111] text-[#D4AF37] shadow-xs'
                  : 'bg-[#F8F5EF] text-[#4A3A28] hover:bg-[#EAE7E1]'
              }`}
            >
              <span>{role}</span>
              {overridden && role !== 'Super Admin' && (
                <span
                  className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-[#D4AF37]' : 'bg-[#C69A43]'}`}
                  title="Customized template"
                />
              )}
            </button>
          );
        })}
      </div>

      {saveError && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-800">
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {saveError}
          </span>
          <button
            type="button"
            onClick={handleSaveRole}
            className="px-3 py-1 rounded-lg bg-rose-700 text-white font-semibold cursor-pointer"
          >
            Retry Save
          </button>
        </div>
      )}

      {/* Permission Matrix Table */}
      <div className={`${CARD_CLS} overflow-hidden`}>
        <div className="px-5 py-4 border-b border-[#EAE7E1] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="font-serif text-lg font-semibold text-[#111111] flex items-center gap-2">
              {selectedRole} Permissions
              {hasOverride && !isSuper && (
                <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#F8F5EF] border border-[#C69A43]/40 text-[#9E741E]">
                  Customized
                </span>
              )}
            </h4>
            <p className="text-xs text-[#6E5636]">
              {isSuper
                ? 'Super Admin retains irrevocable full access across every module and cannot be downgraded.'
                : 'Toggle allowed actions per module, then save to persist changes in the database.'}
            </p>
          </div>

          {!isSuper && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleResetToDefaults}
                className="px-3.5 py-2 rounded-lg border border-[#EAE7E1] bg-[#F8F5EF] hover:border-[#C69A43] text-xs font-semibold text-[#111111] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Role Defaults
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveRole}
                className="px-5 py-2 rounded-lg bg-[#111111] hover:bg-[#222222] text-[#D4AF37] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                {saving ? 'Saving...' : 'Save Role Permissions'}
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className={TH_CLS}>
              <tr>
                <th className="py-3 px-4">Module</th>
                {catalog.actions.map((act) => (
                  <th key={act} className="py-3 px-3 text-center capitalize">
                    {act === 'manageSettings' ? 'Manage Settings' : act}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE7E1]">
              {catalog.modules.map((mod) => {
                const modActions = isSuper
                  ? catalog.actions
                  : draftMatrix[mod] || [];
                return (
                  <tr key={mod} className="hover:bg-[#F8F5EF]/60">
                    <td className="py-2.5 px-4 font-semibold capitalize text-[#111111]">{mod}</td>
                    {catalog.actions.map((act) => {
                      const checked = modActions.includes(act);
                      return (
                        <td key={act} className="py-2.5 px-3 text-center">
                          <input
                            type="checkbox"
                            aria-label={`${selectedRole} ${mod} ${act}`}
                            checked={checked}
                            disabled={isSuper || saving}
                            onChange={() => togglePermission(mod, act)}
                            className="accent-[#111111] w-4 h-4 cursor-pointer disabled:cursor-not-allowed"
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

