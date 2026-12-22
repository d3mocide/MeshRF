import React, { useRef, useEffect } from 'react';
import L from 'leaflet';
import { SlidersHorizontal, ChevronDown, ChevronUp } from 'lucide-react';
import { useUI } from '../../../../context/UIContext';
import { FieldLabel, Slider } from '../../../ui';

const OptimizationSettingsPanel = ({
  active,
  ghostNodes,
  isMobile,
  showSettings,
  setShowSettings,
  locked,
  radiusMeters,
  setRadiusMeters,
  handleRecalculate,
  showHeatmap,
  setShowHeatmap,
}) => {
  const { sidebarIsOpen, units } = useUI();
  const settingsRef = useRef(null);

  useEffect(() => {
    if (settingsRef.current) {
      L.DomEvent.disableClickPropagation(settingsRef.current);
      L.DomEvent.disableScrollPropagation(settingsRef.current);
    }
  });

  if (!active && !ghostNodes.length) return null;

  const isImperial = units === 'imperial';
  const radiusDisplay = isImperial
    ? `${(radiusMeters / 1609.34).toFixed(1)} mi`
    : `${(radiusMeters / 1000).toFixed(1)} km`;

  const leftOffsetClass = !isMobile && sidebarIsOpen ? 'left-[324px]' : 'left-3';

  return (
    <div
      ref={settingsRef}
      style={{
        bottom: isMobile ? 'auto' : 'calc(var(--safe-area-bottom) + 52px)',
        top: isMobile ? 'calc(var(--safe-area-top) + 104px)' : 'auto',
      }}
      className={[
        'fixed z-[550] rounded-[10px] bg-panel backdrop-blur-md border border-border shadow-island text-ink transition-[left] duration-200',
        leftOffsetClass,
      ].join(' ')}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setShowSettings(!showSettings);
        }}
        className="w-full flex items-center justify-between gap-3 px-3 py-2 text-xs font-semibold text-ink hover:text-accent transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-1.5">
          <SlidersHorizontal size={13} className="text-accent" />
          <span>Scan Options</span>
        </span>
        {showSettings ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
      </button>

      {showSettings && (
        <div className="px-3 pb-3 pt-1 border-t border-border space-y-2.5 min-w-[220px]">
          {locked && (
            <div>
              <FieldLabel
                htmlFor="scan-radius-slider"
                label="Scan Radius"
                value={radiusDisplay}
              />
              <Slider
                id="scan-radius-slider"
                ariaLabel="Scan Radius"
                min={1000}
                max={20000}
                step={500}
                value={radiusMeters}
                onChange={(e) => setRadiusMeters(parseFloat(e.target.value))}
                onMouseUp={handleRecalculate}
                onTouchEnd={handleRecalculate}
              />
            </div>
          )}

          <label className="flex items-center gap-2 cursor-pointer text-xs text-ink-secondary select-none">
            <input
              type="checkbox"
              checked={showHeatmap}
              onChange={(e) => setShowHeatmap(e.target.checked)}
              className="accent-accent w-3.5 h-3.5 cursor-pointer"
            />
            <span>Show Signal Heatmap</span>
          </label>
        </div>
      )}
    </div>
  );
};

export default OptimizationSettingsPanel;
