import React, { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Button, FieldLabel, Input } from '../../ui';
import {
  LOW_PRECISION_WARNING_M,
  formatAltitudeMsl,
  formatPrecision,
} from '../../../utils/registryService';

const FT_PER_M = 3.28084;
const MAX_HEIGHT_M = 500;

const HEIGHT_PRESETS_METRIC = [
  { value: 2, label: '2 m', hint: 'Handheld' },
  { value: 5, label: '5 m', hint: 'Roof' },
  { value: 10, label: '10 m', hint: 'Mast' },
  { value: 20, label: '20 m', hint: 'Tower' },
  { value: 30, label: '30 m', hint: 'Hilltop' },
];

const HEIGHT_PRESETS_IMPERIAL = [
  { value: 6, label: '6 ft', hint: 'Handheld' },
  { value: 15, label: '15 ft', hint: 'Roof' },
  { value: 30, label: '30 ft', hint: 'Mast' },
  { value: 65, label: '65 ft', hint: 'Tower' },
  { value: 100, label: '100 ft', hint: 'Hilltop' },
];

/**
 * Prompt the user for an antenna height above ground (AGL) before using a
 * public registry node as Link Analysis Node A (TX) or Node B (RX).
 *
 * No public registry provides antenna height, so the input starts empty and
 * requires an explicit value rather than silently inventing one.
 */
const RegistryHeightModal = ({
  node,
  slot,
  units = 'metric',
  onCancel,
  onConfirm,
}) => {
  const [rawValue, setRawValue] = useState('');

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCancel?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  if (!node || !slot) return null;

  const isImperial = units === 'imperial';
  const unitLabel = isImperial ? 'ft' : 'm';
  const maxDisplay = isImperial ? Math.round(MAX_HEIGHT_M * FT_PER_M) : MAX_HEIGHT_M;
  const presets = isImperial ? HEIGHT_PRESETS_IMPERIAL : HEIGHT_PRESETS_METRIC;

  const parsed = rawValue.trim() === '' ? NaN : Number(rawValue);
  const heightMeters = Number.isFinite(parsed)
    ? isImperial
      ? parsed / FT_PER_M
      : parsed
    : NaN;
  const isValid =
    Number.isFinite(heightMeters) &&
    heightMeters > 0 &&
    heightMeters <= MAX_HEIGHT_M;

  const validationError =
    rawValue.trim() !== '' && !isValid
      ? `Enter a height between 0.1 and ${maxDisplay} ${unitLabel}.`
      : null;

  const precisionM = Number.isFinite(node.position_precision_m)
    ? node.position_precision_m
    : null;
  const hasLowPrecision =
    precisionM !== null && precisionM >= LOW_PRECISION_WARNING_M;
  const precisionText = formatPrecision(precisionM, units);
  const altitudeText = formatAltitudeMsl(node.altitude_m, units);

  const isTx = slot === 'A';
  const slotTitle = isTx ? 'Use as Node A (TX)' : 'Use as Node B (RX)';

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!isValid) return;
    onConfirm(heightMeters);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="registry-height-title"
      onClick={onCancel}
      className="fixed inset-0 z-[800] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[380px] rounded-[12px] bg-panel-solid border border-border shadow-popover text-ink p-4 space-y-3"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={[
                  'w-2.5 h-2.5 rounded-full shrink-0',
                  isTx ? 'bg-good' : 'bg-bad',
                ].join(' ')}
              />
              <h2
                id="registry-height-title"
                className="m-0 text-sm font-bold text-ink"
              >
                {slotTitle}
              </h2>
            </div>
            <div className="mt-1 text-xs text-ink-secondary break-words">
              {node.name || 'Unnamed node'}
            </div>
            <div className="text-[10px] font-mono text-ink-muted tabular-nums">
              {node.lat.toFixed(5)}, {node.lon.toFixed(5)}
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel"
            className="h-7 w-7 rounded-[6px] inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface transition-colors cursor-pointer shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        <p className="m-0 text-xs text-ink-secondary leading-relaxed">
          No public registry reports antenna height. Enter the estimated antenna
          height above ground (AGL) for this node.
        </p>

        {altitudeText && (
          <div className="text-[11px] text-ink-muted bg-surface/60 border border-border rounded-[7px] px-2.5 py-1.5">
            Reported GPS altitude ({altitudeText}) is elevation above sea level,
            not antenna height above ground.
          </div>
        )}

        {hasLowPrecision && (
          <div className="p-2 rounded-[7px] bg-warn-soft border border-warn/35 flex items-start gap-1.5 text-[11px] text-warn leading-snug">
            <AlertTriangle size={13} className="shrink-0 mt-0.5" />
            <span>
              Published position has {precisionText} uncertainty — link results
              may not reflect the node&apos;s actual location.
            </span>
          </div>
        )}

        <div className="space-y-2">
          <FieldLabel
            htmlFor="registry-antenna-height"
            label={`Antenna Height AGL (${unitLabel})`}
          />
          <Input
            id="registry-antenna-height"
            type="number"
            inputMode="decimal"
            step="any"
            min="0.1"
            max={maxDisplay}
            autoFocus
            placeholder={isImperial ? 'e.g. 30' : 'e.g. 10'}
            value={rawValue}
            onChange={(e) => setRawValue(e.target.value)}
          />

          <div className="flex flex-wrap gap-1.5">
            {presets.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => setRawValue(String(preset.value))}
                className="px-2 py-1 rounded-[6px] bg-surface hover:bg-surface-hover border border-border text-[11px] text-ink-secondary hover:text-ink transition-colors cursor-pointer"
              >
                <span className="font-mono font-semibold text-ink">
                  {preset.label}
                </span>{' '}
                <span className="text-ink-muted">{preset.hint}</span>
              </button>
            ))}
          </div>

          {validationError && (
            <div role="alert" className="text-[11px] text-bad">
              {validationError}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="subtle" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={!isValid}
          >
            {isTx ? 'Set as Node A' : 'Set as Node B'}
          </Button>
        </div>
      </form>
    </div>
  );
};

export default RegistryHeightModal;
