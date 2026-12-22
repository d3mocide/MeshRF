import React from 'react';
import { Layers, Mountain } from 'lucide-react';
import { useUI } from '../../../context/UIContext';
import { BASEMAP_OPTIONS } from '../mapStyles';

const MapBottomBar = ({
  cursorCoords,
  toolMode,
  showRFLegend = false,
  showViewshedLegend = false,
  showViewshedShadows = false,
  showHillshade = true,
  onToggleHillshade,
  registryAttributions = [],
  hideOnMobile = false,
}) => {
  const { sidebarIsOpen, isMobile, mapStyle, setMapStyle } = useUI();

  if (isMobile && hideOnMobile) return null;

  const leftOffsetClass = !isMobile && sidebarIsOpen ? 'left-[324px]' : 'left-3';

  return (
    <div
      className={[
        'fixed z-[500] flex flex-wrap items-center gap-2 pointer-events-none transition-[left] duration-200 ease-out',
        leftOffsetClass,
      ].join(' ')}
      style={{ bottom: 'calc(var(--safe-area-bottom) + 12px)' }}
    >
      {/* Basemap Picker + Hillshade Toggle + Cursor Coordinates */}
      <div className="pointer-events-auto inline-flex items-center gap-2 h-8 px-2.5 rounded-[8px] bg-panel backdrop-blur-md border border-border shadow-island text-xs text-ink-secondary">
        <div className="inline-flex items-center gap-1.5">
          <Layers size={13} className="text-ink-muted shrink-0" />
          <select
            aria-label="Map style"
            value={mapStyle}
            onChange={(e) => setMapStyle(e.target.value)}
            className="bg-transparent text-xs font-medium text-ink border-none cursor-pointer focus:outline-none pr-1"
          >
            {BASEMAP_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <span className="h-3.5 w-px bg-border" aria-hidden="true" />

        <button
          type="button"
          onClick={onToggleHillshade}
          aria-pressed={showHillshade}
          title="Toggle DEM terrain hillshade"
          className={[
            'inline-flex items-center gap-1 text-[11px] font-semibold px-1.5 py-0.5 rounded-[5px] transition-colors cursor-pointer',
            showHillshade
              ? 'bg-accent-soft text-accent'
              : 'text-ink-muted hover:text-ink',
          ].join(' ')}
        >
          <Mountain size={12} />
          <span>Relief</span>
        </button>

        {!isMobile && cursorCoords && (
          <>
            <span className="h-3.5 w-px bg-border" aria-hidden="true" />
            <span className="font-mono text-[11px] text-ink-muted tabular-nums select-text">
              {cursorCoords.lat.toFixed(5)}, {cursorCoords.lng.toFixed(5)}
            </span>
          </>
        )}
      </div>

      {/* Dynamic RF Coverage Legend */}
      {toolMode === 'rf_coverage' && showRFLegend && (
        <div className="pointer-events-auto inline-flex items-center gap-2 h-8 px-2.5 rounded-[8px] bg-panel backdrop-blur-md border border-border shadow-island text-[11px] text-ink-secondary">
          <span className="text-ink-muted font-medium">Margin:</span>
          <span className="font-mono text-[10px]">−8</span>
          <div
            aria-hidden="true"
            className="w-20 h-2 rounded-full"
            style={{
              background:
                'linear-gradient(90deg, #9333ea 0%, #f97316 28%, #facc15 55%, #84cc16 78%, #22c55e 100%)',
            }}
          />
          <span className="font-mono text-[10px]">+20 dB</span>
        </div>
      )}

      {/* Dynamic Viewshed Legend */}
      {toolMode === 'viewshed' && showViewshedLegend && (
        <div className="pointer-events-auto inline-flex items-center gap-2.5 h-8 px-2.5 rounded-[8px] bg-panel backdrop-blur-md border border-border shadow-island text-[11px] text-ink-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e] inline-block" />
            Visible (LOS)
          </span>
          {showViewshedShadows && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#7c3aed] inline-block" />
              Obstructed
            </span>
          )}
        </div>
      )}

      {/* Public Node Registry Source Credits (shown while their nodes are visible) */}
      {registryAttributions.length > 0 && (
        <div
          aria-label="Public node registry attribution"
          className="pointer-events-auto inline-flex items-center gap-1.5 min-h-8 max-w-[min(92vw,520px)] px-2.5 py-1 rounded-[8px] bg-panel backdrop-blur-md border border-border shadow-island text-[11px] text-ink-muted"
        >
          <span className="font-semibold text-ink-secondary shrink-0">Nodes:</span>
          <span className="truncate" title={registryAttributions.join(' · ')}>
            {registryAttributions.join(' · ')}
          </span>
        </div>
      )}
    </div>
  );
};

export default MapBottomBar;
