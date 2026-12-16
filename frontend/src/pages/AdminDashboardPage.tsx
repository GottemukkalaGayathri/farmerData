import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import { AdminShell } from '../components/AdminShell';
import { AuthGate } from '../components/AuthGate';

interface DashboardStats {
  totalRegisteredFarmers: number;
  totalUsers: number;
  totalAdmins: number;
  totalSelfRegistrations: number;
}

const statisticCards: Array<{ key: keyof DashboardStats; label: string; description: string; icon: string; tone: string }> = [
  { key: 'totalRegisteredFarmers', label: 'Registered farmers', description: 'All farmer records', icon: '♧', tone: 'sage' },
  { key: 'totalUsers', label: 'Total users', description: 'All user accounts', icon: '♙', tone: 'blue' },
  { key: 'totalAdmins', label: 'Total admins', description: 'Administrator accounts', icon: '⌑', tone: 'gold' },
  { key: 'totalSelfRegistrations', label: 'Self registrations', description: 'Registered directly by farmers', icon: '↗', tone: 'green' },
];

export function AdminDashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiRequest<{ data: DashboardStats }>('/dashboard/stats');
      setStats(response.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Dashboard statistics could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadStats(); }, [loadStats]);

  return (
    <AuthGate adminOnly>
      {(user) => (
        <AdminShell user={user} current="dashboard">
          <div className="admin-page-heading dashboard-page-heading">
            <div>
              <span className="page-eyebrow">YOUR WORKSPACE</span>
              <h1>Good to see you, {user.name.split(' ')[0]}.</h1>
              <p>A live overview of the FarmersData network.</p>
            </div>
            <div className="dashboard-heading-actions"><a className="admin-secondary-link" href="/register" target="_blank" rel="noreferrer">Public registration <span>↗</span></a><a className="admin-primary-link" href="/admin/farmers">Add farmer <span>＋</span></a></div>
          </div>

          {error && <div className="admin-alert dashboard-error" role="alert"><span>{error}</span><button type="button" onClick={() => void loadStats()}>Try again</button></div>}

          <section className="dashboard-stats" aria-label="Dashboard statistics" aria-busy={loading}>
            {statisticCards.map((card) => (
              <article className="admin-stat-card" key={card.key}>
                <div className={`stat-icon stat-icon-${card.tone}`} aria-hidden="true">{card.icon}</div>
                <span className="metric-label">{card.label}</span>
                <strong className={loading ? 'stat-loading' : ''}>{loading ? '—' : stats?.[card.key] ?? 0}</strong>
                <small>{card.description}</small>
              </article>
            ))}
          </section>
          {loading && <p className="stats-loading-note"><span className="spinner" /> Loading live statistics from the database…</p>}

          <section className="admin-welcome-card dashboard-welcome">
            <span className="welcome-spark">✳</span>
            <div><span className="metric-label">FARMERSDATA NETWORK</span><h2>Growing together.</h2><p>Every farmer in the network starts with a story. Thank you for helping those stories grow.</p></div>
          </section>

          <section className="admin-info-panel">
            <div className="panel-heading"><div><span className="page-eyebrow">ACCOUNT</span><h2>Your administrator profile</h2></div><a href="/admin/change-password">Change password →</a></div>
            <div className="profile-row"><span className="admin-avatar large">{user.name.slice(0, 1).toUpperCase()}</span><div><strong>{user.name}</strong><small>{user.email}</small></div><span className="role-pill">{user.role}</span></div>
          </section>
          <p className="admin-bottom-note">FarmersData Administration <span>·</span> Secure workspace</p>
        </AdminShell>
      )}
    </AuthGate>
  );
}
