import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../api/client';
import { AdminShell } from '../components/AdminShell';
import { AuthGate, type AuthUser } from '../components/AuthGate';

interface ManagedUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'user';
  status: 'active' | 'inactive';
  isSuperAdmin: boolean;
  createdAt: string;
}
interface Pagination { page: number; limit: number; total: number; totalPages: number }
interface UserForm {
  name: string;
  email: string;
  role: 'admin' | 'user';
  status: 'active' | 'inactive';
  password: string;
  confirmPassword: string;
}
const emptyForm: UserForm = { name: '', email: '', role: 'user', status: 'active', password: '', confirmPassword: '' };
const PAGE_SIZE = 10;

export function AdminUsersPage() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: PAGE_SIZE, total: 0, totalPages: 0 });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyUserId, setBusyUserId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [form, setForm] = useState<UserForm>(emptyForm);
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE), search });
    try {
      const response = await apiRequest<{ data: ManagedUser[]; pagination: Pagination }>(`/users?${query.toString()}`);
      setUsers(response.data);
      setPagination(response.pagination);
      if (response.data.length === 0 && response.pagination.total > 0 && page > response.pagination.totalPages) setPage(response.pagination.totalPages);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Users could not be loaded. Please try again.');
    } finally { setLoading(false); }
  }, [page, search]);

  useEffect(() => { void loadUsers(); }, [loadUsers, reloadKey]);

  function openCreateModal() {
    setEditingUser(null); setForm(emptyForm); setFormError(''); setShowPassword(false); setModalOpen(true);
  }

  function openEditModal(user: ManagedUser) {
    setEditingUser(user);
    setForm({ name: user.name, email: user.email, role: user.role, status: user.status, password: '', confirmPassword: '' });
    setFormError(''); setShowPassword(false); setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;
    setModalOpen(false); setEditingUser(null); setForm(emptyForm); setFormError('');
  }

  async function submitUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setFormError('');
    if (!form.name.trim()) { setFormError('Enter the user’s full name.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) { setFormError('Enter a valid email address.'); return; }
    if (!editingUser) {
      if (form.password.length < 8 || !/[a-z]/.test(form.password) || !/[A-Z]/.test(form.password) || !/\d/.test(form.password) || !/[^A-Za-z0-9]/.test(form.password)) {
        setFormError('Use at least 8 characters with uppercase, lowercase, a number, and a symbol.'); return;
      }
      if (form.password !== form.confirmPassword) { setFormError('Passwords do not match.'); return; }
    }
    setSaving(true);
    try {
      if (editingUser) {
        await apiRequest(`/users/${encodeURIComponent(editingUser.id)}`, { method: 'PUT', body: JSON.stringify({ name: form.name.trim(), email: form.email.trim(), role: form.role, isActive: form.status === 'active' }) });
        setNotice('User details updated.');
      } else {
        await apiRequest('/users', { method: 'POST', body: JSON.stringify({ name: form.name.trim(), email: form.email.trim(), role: form.role, password: form.password }) });
        setNotice('User account created. They will be asked to change their password after signing in.');
        setPage(1);
      }
      setModalOpen(false); setEditingUser(null); setForm(emptyForm); setReloadKey((value) => value + 1);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'The user could not be saved.');
    } finally { setSaving(false); }
  }

  async function toggleStatus(user: ManagedUser, currentUser: AuthUser) {
    if (user.id === currentUser.id && user.status === 'active') {
      setError('You cannot deactivate your own account.'); return;
    }
    const nextStatus = user.status === 'active' ? 'inactive' : 'active';
    setBusyUserId(user.id); setError(''); setNotice('');
    try {
      await apiRequest(`/users/${encodeURIComponent(user.id)}/status`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) });
      setNotice(`${user.name} is now ${nextStatus}.`); setReloadKey((value) => value + 1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'User status could not be changed.'); }
    finally { setBusyUserId(''); }
  }

  async function deleteUser(user: ManagedUser, currentUser: AuthUser) {
    if (user.id === currentUser.id) { setError('You cannot delete the account you are currently using.'); return; }
    if (!window.confirm(`Delete ${user.name} (${user.email})? This action cannot be undone.`)) return;
    setBusyUserId(user.id); setError(''); setNotice('');
    try {
      await apiRequest(`/users/${encodeURIComponent(user.id)}`, { method: 'DELETE' });
      setNotice(`${user.name} was deleted.`); setReloadKey((value) => value + 1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'User could not be deleted.'); }
    finally { setBusyUserId(''); }
  }

  const firstItem = pagination.total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastItem = Math.min(page * PAGE_SIZE, pagination.total);

  return (
    <AuthGate adminOnly>
      {(currentUser) => <AdminShell user={currentUser} current="users">
        <div className="admin-page-heading users-page-heading">
          <div><span className="page-eyebrow">ACCESS CONTROL</span><h1>User management</h1><p>Manage accounts, roles, and access to the administration workspace.</p></div>
          <button className="admin-primary-link add-user-button" type="button" onClick={openCreateModal}><span>＋</span> Add user</button>
        </div>

        {error && <div className="admin-alert users-alert" role="alert"><span>{error}</span><button type="button" onClick={() => void loadUsers()}>Retry</button></div>}
        {notice && <div className="users-notice" role="status"><span>✓</span>{notice}<button type="button" onClick={() => setNotice('')} aria-label="Dismiss notification">×</button></div>}

        <section className="admin-info-panel users-panel">
          <div className="users-toolbar"><div><span className="page-eyebrow">TEAM DIRECTORY</span><h2>Users <span>{pagination.total}</span></h2></div><label className="users-search"><span aria-hidden="true">⌕</span><input type="search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search name or email" aria-label="Search users by name or email" />{searchInput && <button type="button" onClick={() => setSearchInput('')} aria-label="Clear search">×</button>}</label></div>

          <div className="users-table-wrap"><table className="users-table"><thead><tr><th>S.NO</th><th>USER</th><th>EMAIL</th><th>ROLE</th><th>STATUS</th><th>CREATED DATE</th><th>ACTIONS</th></tr></thead><tbody>
            {loading ? <tr><td colSpan={7}><div className="users-loading"><span className="spinner"/> Loading users from the database…</div></td></tr> : users.length === 0 ? <tr><td colSpan={7}><div className="users-empty"><span>♙</span><strong>{search ? 'No matching users' : 'No user accounts yet'}</strong><small>{search ? 'Try another name or email address.' : 'Add a user to get started.'}</small>{!search && <button className="text-action" type="button" onClick={openCreateModal}>Add the first user</button>}</div></td></tr> : users.map((user, index) => <tr key={user.id}>
              <td className="serial-cell">{firstItem + index}</td>
              <td><div className="managed-user-name"><span className={`table-avatar ${user.isSuperAdmin ? 'superadmin-avatar' : ''}`}>{user.name.slice(0, 1).toUpperCase()}</span><span><strong>{user.name}</strong>{user.isSuperAdmin && <small className="superadmin-label">SUPER ADMIN</small>}</span></div></td>
              <td className="user-email-cell">{user.email}</td>
              <td><span className={`managed-role role-${user.role}`}>{user.role === 'admin' ? 'Admin' : 'User'}</span></td>
              <td><span className={`status-badge status-${user.status}`}><span/>{user.status === 'active' ? 'Active' : 'Inactive'}</span></td>
              <td className="date-cell">{new Date(user.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}</td>
              <td><div className="user-row-actions"><button type="button" className="row-action edit-action" onClick={() => openEditModal(user)} disabled={busyUserId === user.id}>Edit</button><button type="button" className="row-action" onClick={() => void toggleStatus(user, currentUser)} disabled={busyUserId === user.id || user.id === currentUser.id}>{busyUserId === user.id ? 'Saving…' : user.status === 'active' ? 'Deactivate' : 'Activate'}</button><button type="button" className="row-action delete-action" onClick={() => void deleteUser(user, currentUser)} disabled={busyUserId === user.id || user.id === currentUser.id}>Delete</button></div></td>
            </tr>)}
          </tbody></table></div>

          <footer className="users-pagination"><span>Showing {firstItem}–{lastItem} of {pagination.total} users</span><div><button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={loading || page <= 1}>← Previous</button><span>Page {pagination.totalPages === 0 ? 0 : page} of {pagination.totalPages}</span><button type="button" onClick={() => setPage((value) => Math.min(pagination.totalPages, value + 1))} disabled={loading || page >= pagination.totalPages}>Next →</button></div></footer>
        </section>
        <p className="admin-bottom-note">Only administrators can manage users. <span>·</span> Passwords are securely hashed</p>

        {modalOpen && <div className="user-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}><section className="user-modal" role="dialog" aria-modal="true" aria-labelledby="user-modal-title"><header className="user-modal-header"><div><span className="page-eyebrow">USER ACCOUNT</span><h2 id="user-modal-title">{editingUser ? 'Edit user' : 'Add a user'}</h2><p>{editingUser ? 'Update this account’s details and access.' : 'Create an account for your workspace.'}</p></div><button type="button" className="modal-close" onClick={closeModal} aria-label="Close dialog" disabled={saving}>×</button></header>
          {formError && <div className="login-error" role="alert"><span>!</span>{formError}</div>}
          <form className="user-form" onSubmit={(event) => void submitUser(event)} noValidate>
            <label htmlFor="managed-name">Full name <b>*</b></label><input id="managed-name" autoComplete="name" maxLength={120} value={form.name} onChange={(event) => setForm((value) => ({ ...value, name: event.target.value }))} disabled={saving} required />
            <label htmlFor="managed-email">Email address <b>*</b></label><input id="managed-email" type="email" autoComplete="email" maxLength={254} value={form.email} onChange={(event) => setForm((value) => ({ ...value, email: event.target.value }))} disabled={saving} required />
            <label htmlFor="managed-role">Role <b>*</b></label><select id="managed-role" value={form.role} onChange={(event) => setForm((value) => ({ ...value, role: event.target.value as UserForm['role'] }))} disabled={saving || Boolean(editingUser?.isSuperAdmin)}><option value="user">User</option><option value="admin">Admin</option></select>
            {editingUser ? <><label htmlFor="managed-status">Status <b>*</b></label><select id="managed-status" value={form.status} onChange={(event) => setForm((value) => ({ ...value, status: event.target.value as UserForm['status'] }))} disabled={saving || editingUser.isSuperAdmin || editingUser.id === currentUser.id}><option value="active">Active</option><option value="inactive">Inactive</option></select>{editingUser.isSuperAdmin && <p className="superadmin-hint">Super Admin access is protected from role changes and deactivation.</p>}</> : <>
              <label htmlFor="managed-password">Password <b>*</b></label><div className="managed-password-field"><input id="managed-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={form.password} onChange={(event) => setForm((value) => ({ ...value, password: event.target.value }))} disabled={saving} required /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button></div>
              <label htmlFor="managed-confirm-password">Confirm password <b>*</b></label><input id="managed-confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={form.confirmPassword} onChange={(event) => setForm((value) => ({ ...value, confirmPassword: event.target.value }))} disabled={saving} required /><p className="password-hint">At least 8 characters, including uppercase, lowercase, a number, and a symbol. New users must change this password when they first sign in.</p>
            </>}
            <footer className="user-form-actions"><button type="button" className="cancel-modal-button" onClick={closeModal} disabled={saving}>Cancel</button><button type="submit" className="admin-primary-link" disabled={saving}>{saving ? 'Saving…' : editingUser ? 'Save changes' : 'Create user'}</button></footer>
          </form>
        </section></div>}
      </AdminShell>}
    </AuthGate>
  );
}
