import { FarmerList } from '../components/FarmerList';
import { useFarmers } from '../hooks/useFarmers';

export function DashboardPage() {
  const { farmers, health, loading, error, refresh } = useFarmers();

  return (
    <section className="dashboard">
      <div className="status-bar">
        <div>
          <span className="status-label">API:</span>{' '}
          <span>{health ? `${health.status} (DB: ${health.database})` : 'Not connected'}</span>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <div className="panel">
        <h2>Farmers Directory</h2>
        {loading ? <p>Loading farmers...</p> : <FarmerList farmers={farmers} />}
      </div>
    </section>
  );
}
