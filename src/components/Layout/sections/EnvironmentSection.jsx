import React from 'react';
import {
  useEnvironment,
  GROUND_TYPES,
  CLIMATE_ZONES,
  RELIABILITY_MODES,
} from '../../../context/EnvironmentContext';
import { useUI } from '../../../context/UIContext';
import { FieldLabel, Select, Input, Slider } from '../../ui';

const EnvironmentSection = () => {
  const {
    kFactor,
    setKFactor,
    clutterHeight,
    setClutterHeight,
    groundType,
    setGroundType,
    climate,
    setClimate,
    fadeMargin,
    setFadeMargin,
    reliabilityMode,
    setReliabilityMode,
    variability,
  } = useEnvironment();

  const { units } = useUI();
  const isImperial = units === 'imperial';

  const clutterDisplay = isImperial
    ? Number((clutterHeight * 3.28084).toFixed(1))
    : clutterHeight;

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <FieldLabel htmlFor="k-factor" label="Refraction (K)" />
          <Input
            type="number"
            step="0.01"
            id="k-factor"
            value={kFactor}
            onChange={(e) => setKFactor(parseFloat(e.target.value) || 0)}
          />
        </div>
        <div>
          <FieldLabel
            htmlFor="clutter-height"
            label={`Clutter (${isImperial ? 'ft' : 'm'})`}
          />
          <Input
            type="number"
            step="1"
            min="0"
            id="clutter-height"
            value={clutterDisplay}
            onChange={(e) => {
              const raw = parseFloat(e.target.value) || 0;
              setClutterHeight(isImperial ? raw / 3.28084 : raw);
            }}
          />
        </div>
      </div>

      {/* Ground Type */}
      <div>
        <FieldLabel htmlFor="ground-type" label="Ground Conductivity" />
        <Select
          id="ground-type"
          value={groundType}
          onChange={(e) => setGroundType(e.target.value)}
        >
          {Object.keys(GROUND_TYPES).map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </Select>
      </div>

      {/* Climate Zone */}
      <div>
        <FieldLabel htmlFor="climate-zone" label="ITM Climate Zone" />
        <Select
          id="climate-zone"
          value={climate}
          onChange={(e) => setClimate(Number(e.target.value))}
        >
          {Object.entries(CLIMATE_ZONES).map(([id, name]) => (
            <option key={id} value={id}>
              {id} — {name}
            </option>
          ))}
        </Select>
      </div>

      {/* Reliability / ITM Variability (ROADMAP P4-6) */}
      <div>
        <FieldLabel
          htmlFor="reliability-mode"
          label="ITM Reliability"
          value={`${variability.time}/${variability.loc}/${variability.sit}`}
        />
        <Select
          id="reliability-mode"
          value={reliabilityMode}
          onChange={(e) => setReliabilityMode(e.target.value)}
        >
          {Object.values(RELIABILITY_MODES).map((mode) => (
            <option key={mode.id} value={mode.id}>
              {mode.name}
            </option>
          ))}
        </Select>
        <p className="text-[11px] text-ink-muted mt-1.5 leading-relaxed m-0">
          {variability.description}
        </p>
      </div>

      {/* Fade Margin */}
      <div>
        <FieldLabel
          htmlFor="fade-margin"
          label="Fade Margin"
          value={`${fadeMargin} dB`}
        />
        <Slider
          id="fade-margin"
          ariaLabel="Fade Margin"
          min={0}
          max={20}
          step={1}
          value={fadeMargin}
          onChange={(e) => setFadeMargin(Number(e.target.value))}
        />
      </div>
    </div>
  );
};

export default EnvironmentSection;
