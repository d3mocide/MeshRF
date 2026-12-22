import React from 'react';
import { useHardware } from '../../../context/HardwareContext';
import { useUI } from '../../../context/UIContext';
import { useEnvironment } from '../../../context/EnvironmentContext';
import { DEVICE_PRESETS, ANTENNA_PRESETS, CABLE_TYPES, groupPresets } from '../../../data/presets';
import { FieldLabel, Select, Input, Slider } from '../../ui';

const HardwareSection = () => {
  const {
    editMode,
    selectedDevice,
    setSelectedDevice,
    selectedAntenna,
    setSelectedAntenna,
    antennaGain,
    setAntennaGain,
    antennaHeight,
    setAntennaHeight,
    selectedCableType,
    setSelectedCableType,
    cableLength,
    setCableLength,
    txPower,
    setTxPower,
    erp,
    cableLoss,
  } = useHardware();

  const { toolMode, units } = useUI();
  const { rxHeight, setRxHeight } = useEnvironment();

  const isCustomAntenna = selectedAntenna === 'CUSTOM';
  const maxPower = DEVICE_PRESETS[selectedDevice]?.tx_power_max || 22;

  const handleTxPowerChange = (e) => {
    const val = Number(e.target.value);
    setTxPower(Math.min(val, maxPower));
  };

  const scopeAccentBorder =
    editMode === 'A'
      ? 'border-l-2 border-l-good pl-2.5'
      : editMode === 'B'
        ? 'border-l-2 border-l-bad pl-2.5'
        : '';

  const heightDisplay =
    units === 'imperial'
      ? `${(antennaHeight * 3.28084).toFixed(0)} ft`
      : `${Number(antennaHeight).toFixed(1)} m`;

  const rxHeightDisplay =
    units === 'imperial'
      ? `${(rxHeight * 3.28084).toFixed(0)} ft`
      : `${rxHeight} m`;

  const rxHeightHint =
    rxHeight <= 2 ? 'Handheld' : rxHeight <= 5 ? 'Vehicle' : 'Mast';

  return (
    <div className={['space-y-3', scopeAccentBorder].join(' ')}>
      {/* Device Preset */}
      <div>
        <FieldLabel htmlFor="device-preset" label="Device Preset" />
        <Select
          id="device-preset"
          value={selectedDevice}
          onChange={(e) => setSelectedDevice(e.target.value)}
        >
          {groupPresets(DEVICE_PRESETS).map(([group, devices]) => (
            <optgroup key={group} label={group}>
              {devices.map((device) => (
                <option key={device.id} value={device.id}>
                  {device.name} ({device.tx_power_max} dBm)
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </div>

      {/* Antenna Type */}
      <div>
        <FieldLabel
          htmlFor="antenna-type"
          label="Antenna"
          value={`${antennaGain} dBi`}
        />
        <Select
          id="antenna-type"
          value={selectedAntenna}
          onChange={(e) => setSelectedAntenna(e.target.value)}
        >
          {Object.values(ANTENNA_PRESETS).map((ant) => (
            <option key={ant.id} value={ant.id}>
              {ant.name} ({ant.gain} dBi)
            </option>
          ))}
        </Select>
      </div>

      {isCustomAntenna && (
        <div>
          <FieldLabel htmlFor="custom-gain" label="Custom Gain (dBi)" />
          <Input
            id="custom-gain"
            type="number"
            step="0.5"
            value={antennaGain}
            onChange={(e) => setAntennaGain(Number(e.target.value))}
          />
        </div>
      )}

      {/* Antenna Height AGL */}
      <div>
        <FieldLabel
          htmlFor="antenna-height"
          label="Height AGL"
          value={heightDisplay}
        />
        <Slider
          id="antenna-height"
          ariaLabel="Antenna Height"
          min={1}
          max={50}
          step={0.5}
          value={antennaHeight}
          onChange={(e) => setAntennaHeight(Number(e.target.value))}
        />
      </div>

      {/* Receiver Height (RF Coverage Tool) */}
      {toolMode === 'rf_coverage' && (
        <div>
          <FieldLabel
            htmlFor="rx-height"
            label="Receiver Height"
            value={rxHeightDisplay}
            hint={`· ${rxHeightHint}`}
          />
          <Slider
            id="rx-height"
            ariaLabel="Receiver Height"
            min={1}
            max={30}
            step={1}
            value={rxHeight}
            color="var(--signal-good)"
            onChange={(e) => setRxHeight(Number(e.target.value))}
          />
        </div>
      )}

      {/* Cable Config */}
      <div className="grid grid-cols-5 gap-2">
        <div className="col-span-3">
          <FieldLabel htmlFor="cable-type" label="Feedline" />
          <Select
            id="cable-type"
            value={selectedCableType}
            onChange={(e) => setSelectedCableType(e.target.value)}
          >
            {Object.values(CABLE_TYPES).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="col-span-2">
          <FieldLabel
            htmlFor="cable-length"
            label={`Len (${units === 'imperial' ? 'ft' : 'm'})`}
          />
          <Input
            id="cable-length"
            type="number"
            min="0"
            step="0.5"
            value={
              units === 'imperial'
                ? Number((cableLength * 3.28084).toFixed(1))
                : Number(Number(cableLength).toFixed(1))
            }
            onChange={(e) => {
              const val = Number(e.target.value);
              setCableLength(units === 'imperial' ? val / 3.28084 : val);
            }}
          />
        </div>
      </div>

      {/* TX Power */}
      <div>
        <FieldLabel
          htmlFor="tx-power"
          label="TX Power"
          value={`${txPower} dBm`}
          hint={`(max ${maxPower})`}
        />
        <Slider
          id="tx-power"
          ariaLabel="TX Power"
          min={0}
          max={maxPower}
          step={1}
          value={txPower}
          onChange={handleTxPowerChange}
        />
      </div>

      {/* Compact Estimated ERP Readout */}
      <div className="flex items-center justify-between px-3 py-2 rounded-[8px] bg-surface border border-border">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Estimated ERP
          </div>
          <div className="text-[11px] font-mono text-ink-muted tabular-nums mt-0.5">
            {txPower} + {antennaGain} − {cableLoss} dB
          </div>
        </div>
        <div className="text-base font-mono font-bold text-accent tabular-nums">
          {erp} <span className="text-xs font-medium text-ink-muted">dBm</span>
        </div>
      </div>
    </div>
  );
};

export default HardwareSection;
