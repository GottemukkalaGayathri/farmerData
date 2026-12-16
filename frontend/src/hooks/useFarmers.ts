import { useCallback, useEffect, useState } from 'react';
import { fetchFarmers, fetchHealth } from '../api/farmers';
import type { Farmer, HealthStatus } from '../types/farmer';

interface UseFarmersResult {
  farmers: Farmer[];
  health: HealthStatus | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

/** Loads backend health status and farmer records. */
export function useFarmers(region?: string): UseFarmersResult {
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [healthResult, farmersResult] = await Promise.all([
        fetchHealth(),
        fetchFarmers(region),
      ]);
      setHealth(healthResult);
      setFarmers(farmersResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [region]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { farmers, health, loading, error, refresh };
}
