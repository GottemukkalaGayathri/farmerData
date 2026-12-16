import type { ReactNode } from 'react';
import { clearCachedAuthUser, type AuthUser } from './AuthGate';
import { apiRequest } from '../api/client';

interface AdminShellProps {
  user: AuthUser;
  current: 'dashboard' | 'farmers' | 'users' | 'password';
  children: ReactNode;
}

export function AdminShell({ user, current, children }: AdminShellProps) {
  async function logout() {
    try { await apiRequest('/auth/logout', { method: 'POST' }); } finally { clearCachedAuthUser(); window.location.assign('/login'); }
  }

  return (
    <div className="admin-page">
      <aside className="admin-sidebar">
        <a className="admin-brand" href="/admin/dashboard" aria-label="firm.farm admin dashboard"><img className="brand-logo" src="/images/logo.jpeg" alt="firm.farm by firmcompute" /></a>
        <div className="admin-workspace"><span className="workspace-icon">⌂</span><span><strong>FarmersData</strong><small>Administration</small></span><span className="workspace-chevron">⌄</span></div>
        <p className="admin-nav-label">WORKSPACE</p>
        <nav className="admin-nav" aria-label="Admin navigation">
          <a className={current === 'dashboard' ? 'active' : ''} href="/admin/dashboard" aria-label="Dashboard" title="Dashboard"><span aria-hidden="true">▦</span><span className="admin-nav-text">Dashboard</span></a>
          {user.role === 'admin' && <a className={current === 'farmers' ? 'active' : ''} href="/admin/farmers" aria-label="Farmers" title="Farmers"><span aria-hidden="true">♧</span><span className="admin-nav-text">Farmers</span></a>}
          {user.role === 'admin' && <a className={current === 'users' ? 'active' : ''} href="/admin/users" aria-label="Users" title="Users"><span aria-hidden="true">♙</span><span className="admin-nav-text">Users</span></a>}
        </nav>
        <div className="sidebar-bottom"><span className="sidebar-sprout">✳</span><p>Growing together,<br />one farm at a time.</p><small>FARMERSDATA · ADMIN</small></div>
      </aside>
      <div className="admin-content-wrap">
        <header className="admin-topbar"><div><span className="topbar-kicker">ADMINISTRATION</span><span className="topbar-divider">/</span><span>{current === 'dashboard' ? 'Dashboard' : current === 'farmers' ? 'Farmers' : current === 'users' ? 'Users' : 'Security settings'}</span></div><div className="admin-user-menu"><span className="admin-avatar">{user.name.slice(0, 1).toUpperCase()}</span><span className="admin-user-text"><strong>{user.name}</strong><small>{user.isSuperAdmin ? 'Super Admin' : user.role === 'admin' ? 'Admin' : 'User'}</small></span><button className="logout-button" type="button" onClick={() => void logout()}>Sign out</button></div></header>
        <main className="admin-content">{children}</main>
      </div>
    </div>
  );
}
