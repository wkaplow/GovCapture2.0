import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  KeyRound,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ROLE_LABEL_MAP, SafeUser, USER_ROLES, UserRole } from '../types/auth';

interface UserManagementViewProps {
  authToken: string;
  currentUser: SafeUser;
  onCurrentUserUpdated: (user: SafeUser) => void;
  onUsersChanged?: (users: SafeUser[]) => void;
  onSessionExpired: () => void;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Never';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const UserManagementView: React.FC<UserManagementViewProps> = ({
  authToken,
  currentUser,
  onCurrentUserUpdated,
  onUsersChanged,
  onSessionExpired,
}) => {
  const isAdmin = currentUser.role === 'administrator';

  const [users, setUsers] = useState<SafeUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all');
  const [feedback, setFeedback] = useState<{ tone: 'info' | 'error'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Create / Edit User Modal state (Admin only)
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<SafeUser | null>(null);
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('member');
  const [formActive, setFormActive] = useState(true);
  const [formError, setFormError] = useState('');
  const [formSaving, setFormSaving] = useState(false);

  // Change Own Password Modal state (All authenticated users)
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwError, setPwError] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  const showMessage = useCallback((tone: 'info' | 'error', text: string) => {
    setFeedback({ tone, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  }, []);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/users', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const data = (await res.json()) as { users?: SafeUser[]; error?: string };
      if (!res.ok) {
        showMessage('error', data.error || 'Could not load users.');
        return;
      }
      const loaded = data.users || [];
      setUsers(loaded);
      onUsersChanged?.(loaded);
    } catch {
      showMessage('error', 'Failed to load user directory.');
    } finally {
      setLoading(false);
    }
  }, [authToken, onSessionExpired, onUsersChanged, showMessage]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const counts = useMemo(() => {
    const admins = users.filter((u) => u.role === 'administrator').length;
    const members = users.filter((u) => u.role === 'member').length;
    const readOnly = users.filter((u) => u.role === 'read_only').length;
    return { total: users.length, admins, members, readOnly };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    });
  }, [users, search, roleFilter]);

  const openCreateModal = () => {
    setEditingUser(null);
    setFormName('');
    setFormEmail('');
    setFormPassword('');
    setFormRole('member');
    setFormActive(true);
    setFormError('');
    setUserModalOpen(true);
  };

  const openEditModal = (u: SafeUser) => {
    setEditingUser(u);
    setFormName(u.name);
    setFormEmail(u.email);
    setFormPassword('');
    setFormRole(u.role);
    setFormActive(u.active);
    setFormError('');
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setFormError('');

    if (!formName.trim() || !formEmail.trim()) {
      setFormError('Name and email address are required.');
      return;
    }
    if (!editingUser && formPassword.length < 8) {
      setFormError('Initial password must be at least 8 characters.');
      return;
    }
    if (editingUser && formPassword.length > 0 && formPassword.length < 8) {
      setFormError('New password must be at least 8 characters.');
      return;
    }

    setFormSaving(true);
    try {
      const url = editingUser ? `/api/users/${editingUser.id}` : '/api/users';
      const method = editingUser ? 'PATCH' : 'POST';
      const body: Record<string, unknown> = {
        name: formName.trim(),
        email: formEmail.trim(),
        role: formRole,
      };
      if (editingUser) {
        body.active = formActive;
        if (formPassword.length > 0) body.password = formPassword;
      } else {
        body.password = formPassword;
      }

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(body),
      });

      if (res.status === 401) {
        onSessionExpired();
        return;
      }

      const payload = (await res.json().catch(() => ({}))) as { user?: SafeUser; error?: string };
      if (!res.ok || !payload.user) {
        setFormError(payload.error || 'Could not save user.');
        return;
      }

      if (editingUser) {
        setUsers((prev) => {
          const next = prev.map((u) => (u.id === payload.user!.id ? payload.user! : u));
          onUsersChanged?.(next);
          return next;
        });
        if (payload.user.id === currentUser.id) {
          onCurrentUserUpdated(payload.user);
        }
        showMessage('info', `Updated account for ${payload.user.name}.`);
      } else {
        setUsers((prev) => {
          const next = [...prev, payload.user!].sort((a, b) => a.name.localeCompare(b.name));
          onUsersChanged?.(next);
          return next;
        });
        showMessage('info', `Created ${ROLE_LABEL_MAP[payload.user.role]} account for ${payload.user.name}.`);
      }
      setUserModalOpen(false);
    } catch {
      setFormError('Network error while saving user.');
    } finally {
      setFormSaving(false);
    }
  };

  const handleInlineRoleChange = async (userId: string, nextRole: UserRole) => {
    if (!isAdmin) return;
    try {
      const res = await fetch(`/api/users/${userId}/role`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ role: nextRole }),
      });

      if (res.status === 401) {
        onSessionExpired();
        return;
      }

      const payload = (await res.json().catch(() => ({}))) as { user?: SafeUser; error?: string };
      if (!res.ok || !payload.user) {
        showMessage('error', payload.error || 'Could not update role.');
        return;
      }

      setUsers((prev) => {
        const next = prev.map((u) => (u.id === payload.user!.id ? payload.user! : u));
        onUsersChanged?.(next);
        return next;
      });
      if (payload.user.id === currentUser.id) {
        onCurrentUserUpdated(payload.user);
      }
      showMessage(
        'info',
        `Changed ${payload.user.name}'s role to ${ROLE_LABEL_MAP[payload.user.role]}.`
      );
    } catch {
      showMessage('error', 'Failed to update user role.');
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!isAdmin) return;
    try {
      const res = await fetch(`/api/users/${userId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.status === 401) {
        onSessionExpired();
        return;
      }
      const payload = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok) {
        showMessage('error', payload.error || 'Could not delete user.');
        setConfirmDeleteId(null);
        return;
      }
      setUsers((prev) => {
        const next = prev.filter((u) => u.id !== userId);
        onUsersChanged?.(next);
        return next;
      });
      setConfirmDeleteId(null);
      showMessage('info', 'User account deleted.');
    } catch {
      showMessage('error', 'Failed to delete user.');
    }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    if (newPassword.length < 8) {
      setPwError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwError('New passwords do not match.');
      return;
    }

    setPwSaving(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.status === 401) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setPwError(data.error || 'Current password is incorrect.');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setPwError(data.error || 'Could not change password.');
        return;
      }
      setPwModalOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      showMessage('info', 'Your password has been updated.');
    } catch {
      setPwError('Network error while changing password.');
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Total Users</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {counts.total}
          </div>
          <div className="text-xs text-slate-500">Registered accounts</div>
        </div>
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Administrators</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-blue-700">
            {counts.admins}
          </div>
          <div className="text-xs text-slate-500">Role & user management</div>
        </div>
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Members</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {counts.members}
          </div>
          <div className="text-xs text-slate-500">Pipeline read & write</div>
        </div>
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-slate-500">Read-Only</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-700">
            {counts.readOnly}
          </div>
          <div className="text-xs text-slate-500">View & export only</div>
        </div>
      </section>

      {/* Role Reference Strip */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">System Roles & Permissions</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Only an Administrator can create users, edit accounts, or change user roles
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPwError('');
                setCurrentPassword('');
                setNewPassword('');
                setConfirmNewPassword('');
                setPwModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Change My Password
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add User
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
          {USER_ROLES.map((r) => (
            <div key={r.id}>
              <div
                className={`text-xs font-semibold ${
                  r.id === 'administrator'
                    ? 'text-blue-700'
                    : r.id === 'member'
                      ? 'text-slate-900'
                      : 'text-slate-600'
                }`}
              >
                {r.label}
              </div>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">{r.description}</p>
            </div>
          ))}
        </div>
      </section>

      {!isAdmin && (
        <div className="px-4 py-3 text-xs text-slate-700 bg-slate-100 border border-slate-200 rounded-md flex items-center gap-2">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            You are signed in as <strong>{ROLE_LABEL_MAP[currentUser.role]}</strong>. Only an
            Administrator can create users or change assigned roles.
          </span>
        </div>
      )}

      {feedback && (
        <div
          className={`px-4 py-3 text-sm rounded-md border flex items-center justify-between ${
            feedback.tone === 'error'
              ? 'bg-red-50 text-red-700 border-red-200'
              : 'bg-blue-50 text-blue-900 border-blue-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100"
            aria-label="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search users by name or email..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-700"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as UserRole | 'all')}
          aria-label="Filter by role"
          className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-700"
        >
          <option value="all">All Roles</option>
          {USER_ROLES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
      </div>

      {/* Users Ledger Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading users...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No users match your search criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 pl-5 pr-3">Name & Email</th>
                  <th className="py-3 px-3 whitespace-nowrap">Assigned Role</th>
                  <th className="py-3 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3 px-3 whitespace-nowrap">Created</th>
                  <th className="py-3 px-3 whitespace-nowrap">Last Sign-In</th>
                  {isAdmin && (
                    <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="font-semibold text-slate-900">
                          {u.name}
                          {isSelf && (
                            <span className="ml-2 text-xs font-normal text-slate-500">(You)</span>
                          )}
                        </div>
                        <div className="text-xs font-mono text-slate-500 mt-0.5">{u.email}</div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {isAdmin ? (
                          <select
                            aria-label={`Role for ${u.name}`}
                            value={u.role}
                            onChange={(e) =>
                              handleInlineRoleChange(u.id, e.target.value as UserRole)
                            }
                            className={`text-xs font-semibold bg-white border border-slate-200 rounded px-2.5 py-1.5 focus:outline-none focus:border-blue-700 cursor-pointer ${
                              u.role === 'administrator'
                                ? 'text-blue-700'
                                : u.role === 'member'
                                  ? 'text-slate-900'
                                  : 'text-slate-600'
                            }`}
                          >
                            {USER_ROLES.map((r) => (
                              <option key={r.id} value={r.id} className="text-slate-900">
                                {r.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`text-xs font-semibold ${
                              u.role === 'administrator'
                                ? 'text-blue-700'
                                : u.role === 'member'
                                  ? 'text-slate-900'
                                  : 'text-slate-600'
                            }`}
                          >
                            {ROLE_LABEL_MAP[u.role]}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap text-xs">
                        <span
                          className={
                            u.active
                              ? 'text-emerald-700 font-medium'
                              : 'text-red-700 font-medium'
                          }
                        >
                          {u.active ? 'Active' : 'Deactivated'}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap text-xs font-mono tabular-nums text-slate-600">
                        {formatDateTime(u.createdAt)}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap text-xs font-mono tabular-nums text-slate-600">
                        {formatDateTime(u.lastLoginAt)}
                      </td>

                      {isAdmin && (
                        <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                          {confirmDeleteId === u.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <span className="text-xs text-red-700 font-medium">Delete?</span>
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u.id)}
                                className="px-2 py-1 text-xs font-medium text-white bg-red-600 rounded hover:bg-red-700"
                              >
                                Yes
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-xs text-slate-600 bg-slate-100 rounded hover:bg-slate-200"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                className="p-1.5 text-slate-400 hover:text-blue-700 rounded hover:bg-blue-50"
                                title="Edit user"
                                aria-label={`Edit ${u.name}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {!isSelf && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(u.id)}
                                  className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50"
                                  title="Delete user"
                                  aria-label={`Delete ${u.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Admin Create / Edit User Modal */}
      {userModalOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="user-modal-heading"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 id="user-modal-heading" className="text-base font-semibold text-slate-900">
                {editingUser ? 'Edit User Account' : 'Create User Account'}
              </h3>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="p-6 space-y-4">
              {formError && (
                <div className="px-3.5 py-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g., Elena Vance"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="elena.vance@organization.com"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {editingUser
                    ? 'Reset Password (leave blank to keep existing)'
                    : 'Temporary Password * (min. 8 characters)'}
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  minLength={editingUser ? 0 : 8}
                  value={formPassword}
                  onChange={(e) => setFormPassword(e.target.value)}
                  placeholder={editingUser ? 'Leave blank to keep unchanged' : 'Min. 8 characters'}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Assigned Role *
                </label>
                <select
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                >
                  {USER_ROLES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-slate-500">
                  {USER_ROLES.find((r) => r.id === formRole)?.description}
                </p>
              </div>

              {editingUser && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formActive}
                    onChange={(e) => setFormActive(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700"
                  />
                  Account Active (uncheck to revoke sign-in access)
                </label>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50"
                >
                  {formSaving ? 'Saving...' : editingUser ? 'Save Changes' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Own Password Modal */}
      {pwModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pw-modal-heading"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h3 id="pw-modal-heading" className="text-base font-semibold text-slate-900">
                Change My Password
              </h3>
              <button
                type="button"
                onClick={() => setPwModalOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleChangeOwnPassword} className="p-6 space-y-4">
              {pwError && (
                <div className="px-3.5 py-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
                  {pwError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Current Password *
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  New Password * (min. 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Confirm New Password *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-blue-700"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setPwModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50"
                >
                  {pwSaving ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
