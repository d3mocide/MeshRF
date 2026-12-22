import React, { useState } from 'react';
import CollapsibleSection from './CollapsibleSection';
import { useRadio } from '../../../context/RadioContext';
import { RADIO_PRESETS, groupPresets } from '../../../data/presets';
import { FieldLabel, Select, Input } from '../../ui';

const LoRaBandSection = () => {
  const {
    selectedRadioPreset,
    setSelectedRadioPreset,
    freq,
    setFreq,
    bw,
    setBw,
    sf,
    setSf,
    cr,
    setCr,
  } = useRadio();

  const isCustom = selectedRadioPreset === 'CUSTOM';
  const [isOpen, setIsOpen] = useState(false);

  const alwaysVisibleContent = (
    <div>
      <FieldLabel
        htmlFor="radio-preset"
        label="Radio Preset"
        value={`${freq} MHz`}
      />
      <Select
        id="radio-preset"
        value={selectedRadioPreset}
        onChange={(e) => {
          setSelectedRadioPreset(e.target.value);
          if (e.target.value === 'CUSTOM') setIsOpen(true);
        }}
      >
        {groupPresets(RADIO_PRESETS).map(([group, presets]) => (
          <optgroup key={group} label={group}>
            {presets.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </optgroup>
        ))}
      </Select>
    </div>
  );

  return (
    <CollapsibleSection
      title="LoRa Modem"
      badge={`SF${sf} · ${bw}kHz`}
      isOpen={isOpen || isCustom}
      onToggle={() => setIsOpen((prev) => !prev)}
      alwaysVisible={alwaysVisibleContent}
    >
      <div className="grid grid-cols-2 gap-2 pt-1">
        <div>
          <FieldLabel htmlFor="radio-freq" label="Freq (MHz)" />
          <Input
            id="radio-freq"
            type="number"
            value={freq}
            disabled={!isCustom}
            onChange={(e) => isCustom && setFreq(Number(e.target.value))}
          />
        </div>
        <div>
          <FieldLabel htmlFor="radio-bw" label="BW (kHz)" />
          <Input
            id="radio-bw"
            type="number"
            value={bw}
            disabled={!isCustom}
            onChange={(e) => isCustom && setBw(Number(e.target.value))}
          />
        </div>
        <div>
          <FieldLabel htmlFor="radio-sf" label="SF" />
          <Input
            id="radio-sf"
            type="number"
            min="6"
            max="12"
            value={sf}
            disabled={!isCustom}
            onChange={(e) => isCustom && setSf(Number(e.target.value))}
          />
        </div>
        <div>
          <FieldLabel htmlFor="radio-cr" label="CR" />
          <Input
            id="radio-cr"
            type="number"
            min="5"
            max="8"
            value={cr}
            disabled={!isCustom}
            onChange={(e) => isCustom && setCr(Number(e.target.value))}
          />
        </div>
      </div>
    </CollapsibleSection>
  );
};

export default LoRaBandSection;
