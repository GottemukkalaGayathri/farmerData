import { useState, type FormEvent } from 'react';
import { apiRequest } from '../api/client';
import { AdminShell } from '../components/AdminShell';
import { AuthGate, cacheAuthUser, type AuthUser } from '../components/AuthGate';

export function ChangePasswordPage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('');
    if (newPassword.length < 8) { setError('Choose a password with at least 8 characters.'); return; }
    if (newPassword !== confirmPassword) { setError('Your new passwords do not match.'); return; }
    setLoading(true);
    try {
      const response = await apiRequest<{ user: AuthUser }>('/auth/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });
      cacheAuthUser(response.user);
      window.location.assign('/admin/dashboard');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Password could not be changed.'); setLoading(false); }
  }
  return <AuthGate allowPasswordChange>{(user) => <AdminShell user={user} current="password"><div className="admin-page-heading"><div><span className="page-eyebrow">ACCOUNT SECURITY</span><h1>{user.mustChangePassword ? 'Set a new password' : 'Change password'}</h1><p>{user.mustChangePassword ? 'For your security, update the initial password before continuing.' : 'Choose a new password for your administrator account.'}</p></div>{!user.mustChangePassword && <a className="admin-primary-link" href="/admin/dashboard">Go to dashboard →</a>}</div><section className="admin-info-panel password-panel"><div className="panel-heading"><div><span className="page-eyebrow">PASSWORD</span><h2>Update your sign-in details</h2></div></div>{user.mustChangePassword && <div className="admin-alert info-alert">Your account is using its initial password. A password change is required before accessing admin tools.</div>}{error && <div className="login-error" role="alert"><span>!</span>{error}</div>}<form className="change-password-form" onSubmit={(event) => void submit(event)}><label htmlFor="current-password">Current password</label><input id="current-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required /><label htmlFor="new-password">New password</label><input id="new-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required /><label htmlFor="confirm-password">Confirm new password</label><input id="confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required /><label className="show-password-check"><input type="checkbox" checked={showPassword} onChange={(event) => setShowPassword(event.target.checked)} /> Show passwords</label><p className="password-hint">Use at least 8 characters. You’ll remain signed in after changing it.</p><button className="admin-primary-link password-submit" disabled={loading}>{loading ? 'Saving…' : 'Update password'}</button></form></section></AdminShell>}</AuthGate>;
}
