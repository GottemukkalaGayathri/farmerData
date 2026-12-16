import type { Farmer } from '../types/farmer';

interface FarmerListProps {
  farmers: Farmer[];
}

export function FarmerList({ farmers }: FarmerListProps) {
  if (farmers.length === 0) {
    return (
      <p className="empty-state">
        No farmer records found yet. Add your first record via the API or a form component.
      </p>
    );
  }

  return (
    <ul className="farmer-list">
      {farmers.map((farmer) => (
        <li key={farmer.farmerId} className="farmer-card">
          <div className="farmer-card-header">
            <strong>{farmer.name}</strong>
            <span>{farmer.region}</span>
          </div>
          <p>{farmer.farmSizeAcres} acres</p>
          {(farmer.primaryCrops?.length ?? 0) > 0 && (
            <p className="farmer-crops">Crops: {farmer.primaryCrops.join(', ')}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
