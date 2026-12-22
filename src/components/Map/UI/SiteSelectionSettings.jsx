import React from 'react';
import { FieldLabel, Slider } from '../../ui';

const WEIGHT_META = {
  elevation: { label: 'Elevation', color: '#a855f7' },
  prominence: { label: 'Prominence', color: '#f97316' },
  fresnel: { label: 'Fresnel', color: '#4ade80' },
};

const SiteSelectionSettings = ({ weights, setWeights, active }) => {
  if (!active) return null;

  const handleChange = (key, val) => {
    setWeights((prev) => ({ ...prev, [key]: parseFloat(val) }));
  };

  return (
    <div className="space-y-3">
      <div className="text-xs text-ink-muted leading-relaxed">
        Weight how candidate reception spots are scored during radial coverage scans.
      </div>

      <div className="space-y-3">
        {Object.entries(weights).map(([key, value]) => {
          const meta = WEIGHT_META[key] || { label: key, color: 'var(--accent)' };
          return (
            <div key={key}>
              <FieldLabel
                htmlFor={`weight-${key}`}
                label={meta.label}
                value={`${Math.round(value * 100)}%`}
              />
              <Slider
                id={`weight-${key}`}
                ariaLabel={`${meta.label} weight`}
                min={0}
                max={1}
                step={0.1}
                value={value}
                color={meta.color}
                onChange={(e) => handleChange(key, e.target.value)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SiteSelectionSettings;
