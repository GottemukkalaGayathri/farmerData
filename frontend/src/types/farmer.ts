export interface Farmer {
  farmerId: string;
  name: string;
  region: string;
  farmSizeAcres: number;
  primaryCrops: string[];
  contactPhone?: string;
  farmType?: string;
  capacity?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateFarmerPayload {
  name: string;
  region: string;
  farmSizeAcres: number;
  primaryCrops: string[];
  contactPhone?: string;
}

export interface HealthStatus {
  status: string;
  database: string;
  timestamp: string;
}
