import React from 'react';
import { Layers } from 'lucide-react';
import { useUI } from '../../../context/UIContext';

const BASEMAP_OPTIONS = [
  { id: 'dark', label: 'Dark Matter' },
  { id: 'dark_green', label: 'Dark (Parks)' },
  { id: 'light', label: 'Light' },
  { id: 'topo', label: 'Topography' },
  { id: 'topo_dark', label: 'Dark Topo' },
  { id: 'satellite', label: 'Satellite' },
];

const MapBottomBar = ({
  cursorCoords,
  toolMode,
  showRFLegend = false,
  showViewshedLegend = false,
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
      {/* Basemap Picker + Cursor Coordinates */}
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
          <span className="font-mono text-[10px]">&lt;0</span>
          <div
            aria-hidden="true"
            className="w-20 h-2 rounded-full"
            style={{
              background:
                'linear-gradient(90deg, #6400ff 0%, #ff7800 30%, #ffff00 55%, #64ff00 78%, #00ff41 100%)',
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
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#6b21a8] inline-block" />
            Obstructed
          </span>
        </div>
      )}
    </div>
  );
};

export default MapBottomBar;
