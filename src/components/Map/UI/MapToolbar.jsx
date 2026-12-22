import React, { useState } from 'react';
import {
  Locate,
  Mountain,
  Radio,
  Share2,
  PanelLeftOpen,
  Search,
  Lock,
  Unlock,
  X,
  Loader2,
} from 'lucide-react';
import { useUI } from '../../../context/UIContext';
import { useHardware } from '../../../context/HardwareContext';
import { useToast } from '../../ui';

const TOOLS = [
  { id: 'link', label: 'Link', fullLabel: 'Link Analysis', icon: Share2, keyHint: '1' },
  { id: 'optimize', label: 'Sites', fullLabel: 'Site Analysis', icon: Locate, keyHint: '2' },
  { id: 'viewshed', label: 'Viewshed', fullLabel: 'Viewshed', icon: Mountain, keyHint: '3' },
  { id: 'rf_coverage', label: 'RF Sim', fullLabel: 'RF Simulator', icon: Radio, keyHint: '4' },
];

/**
 * Parse "lat, lon" or "lat lon" coordinate strings offline.
 */
function parseCoords(raw) {
  const match = raw.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

const MapToolbar = ({
  toolMode,
  setToolMode,
  resetToolState,
  onJumpToLocation,
  // Contextual tool actions
  hasLinkNodes = false,
  isLinkLocked = false,
  onToggleLinkLock,
  onClearLink,
  hasViewshed = false,
  onClearViewshed,
  hasRFCoverage = false,
  onClearRFCoverage,
  registryControl = null,
}) => {
  const { sidebarIsOpen, setSidebarIsOpen, isMobile } = useUI();
  const { editMode } = useHardware();
  const { toast } = useToast();

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);

  const toggleMode = (mode) => {
    resetToolState();
    setToolMode(toolMode === mode ? 'none' : mode);
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || !onJumpToLocation) return;

    const coords = parseCoords(trimmed);
    if (coords) {
      onJumpToLocation(coords.lat, coords.lng, 14);
      setQuery('');
      return;
    }

    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(trimmed)}`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) throw new Error('Geocoder unavailable');
      const data = await res.json();
      if (data && data.length > 0) {
        onJumpToLocation(Number(data[0].lat), Number(data[0].lon), 13);
        setQuery('');
      } else {
        toast({
          type: 'info',
          title: 'Location Not Found',
          message: `No match for "${trimmed}". You can also enter "lat, lon".`,
        });
      }
    } catch {
      toast({
        type: 'error',
        title: 'Search Unavailable',
        message: 'Place lookup failed (offline?). Enter coordinates like "45.515, -122.678".',
      });
    } finally {
      setSearching(false);
    }
  };

  const leftOffsetClass = !isMobile && sidebarIsOpen ? 'left-[324px]' : 'left-3';

  return (
    <div
      className={[
        'fixed z-[500] flex flex-col items-start gap-2 pointer-events-none transition-[left] duration-200 ease-out',
        leftOffsetClass,
        isMobile ? 'right-3' : '',
      ].join(' ')}
      style={{ top: 'calc(var(--safe-area-top) + 12px)' }}
    >
      {/* Row 1: Expand Dock Button (when closed) + Tool Switcher */}
      <div
        className={[
          'flex items-center gap-2 pointer-events-auto',
          isMobile ? 'w-full' : 'max-w-full',
        ].join(' ')}
      >
        {(!sidebarIsOpen || isMobile) && (
          <button
            type="button"
            onClick={() => setSidebarIsOpen(true)}
            title="Open configuration dock"
            aria-label="Open configuration dock"
            className="relative h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-[10px] bg-panel backdrop-blur-md border border-border shadow-island text-ink hover:border-border-strong transition-colors cursor-pointer"
          >
            <PanelLeftOpen size={16} />
            {editMode !== 'GLOBAL' && (
              <span
                className={[
                  'absolute top-1.5 right-1.5 w-2 h-2 rounded-full',
                  editMode === 'A' ? 'bg-good' : 'bg-bad',
                ].join(' ')}
              />
            )}
          </button>
        )}

        <div
          role="toolbar"
          aria-label="RF Analysis Tools"
          className={[
            'flex items-center gap-1 p-1 rounded-[10px] bg-panel backdrop-blur-md border border-border shadow-island overflow-x-auto no-scrollbar',
            isMobile ? 'flex-1 min-w-0' : 'max-w-full',
          ].join(' ')}
        >
          {TOOLS.map((tool) => {
            const active = toolMode === tool.id;
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                aria-pressed={active}
                title={`${tool.fullLabel} (${tool.keyHint})`}
                onClick={() => toggleMode(tool.id)}
                className={[
                  'h-7 px-2.5 rounded-[7px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer select-none',
                  isMobile ? 'flex-auto' : 'shrink-0',
                  active
                    ? 'bg-accent text-accent-fg shadow-xs'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface',
                ].join(' ')}
              >
                <Icon size={14} className="shrink-0" />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Row 2: Search / Coordinate Jump + Contextual Tool Actions */}
      <div
        className={[
          'flex flex-wrap items-center gap-1.5 pointer-events-auto',
          isMobile ? 'w-full' : '',
        ].join(' ')}
      >
        <form
          onSubmit={handleSearchSubmit}
          className={[
            'relative flex items-center',
            isMobile ? 'flex-1 min-w-[140px]' : 'w-[210px] sm:w-[235px]',
          ].join(' ')}
        >
          {searching ? (
            <Loader2
              size={13}
              className="absolute left-2.5 text-accent animate-spin pointer-events-none"
            />
          ) : (
            <Search
              size={13}
              className="absolute left-2.5 text-ink-muted pointer-events-none"
            />
          )}
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search place or lat, lon…"
            aria-label="Search location or enter coordinates"
            className="w-full h-8 pl-8 pr-7 rounded-[8px] bg-panel backdrop-blur-md border border-border shadow-island text-xs text-ink placeholder:text-ink-muted hover:border-border-strong focus:border-accent transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 text-ink-muted hover:text-ink cursor-pointer"
            >
              <X size={13} />
            </button>
          )}
        </form>

        {/* Public Node Registry Overlay Toggle (only rendered when sources are enabled) */}
        {registryControl}

        {/* Link Tool Contextual Actions */}
        {hasLinkNodes && (
          <>
            <button
              type="button"
              onClick={onToggleLinkLock}
              aria-pressed={isLinkLocked}
              className={[
                'h-8 px-2.5 rounded-[8px] inline-flex items-center gap-1.5 text-xs font-semibold border shadow-island backdrop-blur-md transition-colors cursor-pointer',
                isLinkLocked
                  ? 'bg-accent text-accent-fg border-transparent'
                  : 'bg-panel text-ink border-border hover:border-border-strong',
              ].join(' ')}
            >
              {isLinkLocked ? <Lock size={13} /> : <Unlock size={13} />}
              <span>{isLinkLocked ? 'Locked' : 'Lock'}</span>
            </button>

            <button
              type="button"
              onClick={onClearLink}
              className="h-8 px-2.5 rounded-[8px] inline-flex items-center gap-1 text-xs font-semibold bg-panel backdrop-blur-md border border-bad/40 text-bad hover:bg-bad-soft shadow-island transition-colors cursor-pointer"
            >
              <X size={13} />
              <span>Clear Link</span>
            </button>
          </>
        )}

        {/* Viewshed Contextual Clear */}
        {toolMode === 'viewshed' && hasViewshed && (
          <button
            type="button"
            onClick={onClearViewshed}
            className="h-8 px-2.5 rounded-[8px] inline-flex items-center gap-1 text-xs font-semibold bg-panel backdrop-blur-md border border-bad/40 text-bad hover:bg-bad-soft shadow-island transition-colors cursor-pointer"
          >
            <X size={13} />
            <span>Clear Viewshed</span>
          </button>
        )}

        {/* RF Coverage Contextual Clear */}
        {toolMode === 'rf_coverage' && hasRFCoverage && (
          <button
            type="button"
            onClick={onClearRFCoverage}
            className="h-8 px-2.5 rounded-[8px] inline-flex items-center gap-1 text-xs font-semibold bg-panel backdrop-blur-md border border-bad/40 text-bad hover:bg-bad-soft shadow-island transition-colors cursor-pointer"
          >
            <X size={13} />
            <span>Clear RF</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default MapToolbar;
