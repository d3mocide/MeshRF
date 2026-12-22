import React, { useState, useEffect } from 'react';
import { Plus } from 'lucide-react';
import { Button, Input } from '../../ui';

const AddNodeForm = ({ selectedLocation, onAdd }) => {
  const [manualLat, setManualLat] = useState('');
  const [manualLon, setManualLon] = useState('');

  useEffect(() => {
    if (selectedLocation) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setManualLat(selectedLocation.lat.toFixed(6));
      setManualLon(selectedLocation.lng.toFixed(6));
    }
  }, [selectedLocation]);

  const handleAddClick = (e) => {
    e.preventDefault();
    const lat = parseFloat(manualLat);
    const lon = parseFloat(manualLon);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      onAdd(lat, lon);
      setManualLat('');
      setManualLon('');
    }
  };

  return (
    <form onSubmit={handleAddClick} className="grid grid-cols-7 gap-1.5 mb-3">
      <Input
        type="number"
        step="any"
        placeholder="Lat"
        aria-label="Latitude"
        value={manualLat}
        onChange={(e) => setManualLat(e.target.value)}
        className="col-span-3"
      />
      <Input
        type="number"
        step="any"
        placeholder="Lon"
        aria-label="Longitude"
        value={manualLon}
        onChange={(e) => setManualLon(e.target.value)}
        className="col-span-3"
      />
      <Button
        type="submit"
        variant="subtle"
        size="sm"
        title="Add candidate site"
        aria-label="Add candidate site"
        className="col-span-1 px-0"
      >
        <Plus size={14} />
      </Button>
    </form>
  );
};

export default AddNodeForm;
