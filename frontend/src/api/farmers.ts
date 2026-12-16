import { apiRequest } from './client';
import type { CreateFarmerPayload, Farmer, HealthStatus } from '../types/farmer';

interface DataEnvelope<T> {
  data: T;
}

export async function fetchHealth(): Promise<HealthStatus> {
  return apiRequest<HealthStatus>('/health');
}

export async function fetchFarmers(region?: string): Promise<Farmer[]> {
  const query = region ? `?region=${encodeURIComponent(region)}` : '';
  const response = await apiRequest<DataEnvelope<Farmer[]>>(`/farmers${query}`);
  return response.data;
}

export async function createFarmer(payload: CreateFarmerPayload): Promise<Farmer> {
  const response = await apiRequest<DataEnvelope<Farmer>>('/farmers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return response.data;
}

export async function deleteFarmer(id: string): Promise<void> {
  await apiRequest<void>(`/farmers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
