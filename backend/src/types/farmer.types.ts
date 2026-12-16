export interface CreateFarmerInput {
  name: string;
  region: string;
  farmSizeAcres: number;
  primaryCrops: string[];
  contactPhone?: string;
}

export type UpdateFarmerInput = Partial<CreateFarmerInput>;
