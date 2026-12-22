import React, { useState } from 'react';
import { Mountain, RefreshCw, Loader2, ChevronDown, ChevronUp } from 'lucide-react';
import { useUI } from '../../../context/UIContext';
import { useMapLibre } from '../MapContext';
import { Button, FieldLabel, Slider, Badge } from '../../ui';

const ViewshedControl = ({
  maxDist,
  setMaxDist,
  isCalculating,
  progress,
  onRecalculate,
  hasObserver = false,
  showShadows = false,
  setShowShadows,
  viewshedStats = null,
  isMobile,
}) => {
  const { units } = useUI();
  const { overlayOpacity, setOverlayOpacity } = useMapLibre();
  const [draftDist, setDraftDist] = useState(null);
  const [isMinimized, setIsMinimized] = useState(false);
  const localDist = draftDist ?? maxDist;

  const isImperial = units === 'imperial';
  const distDisplay = isImperial
    ? `${(localDist / 1609.34).toFixed(1)} mi`
    : `${(localDist / 1000).toFixed(1)} km`;

  const handleChange = (e) => setDraftDist(Number(e.target.value));
  const handleCommit = () => {
    if (draftDist !== null) {
      setMaxDist(draftDist);
      setDraftDist(null);
    }
  };

  return (
    <div
      style={{
        paddingBottom: isMobile ? 'calc(16px + var(--safe-area-bottom))' : '16px',
      }}
      className={[
        'fixed z-[600] bg-panel backdrop-blur-md border border-border shadow-island text-ink p-4 space-y-3',
        isMobile
          ? 'bottom-0 left-0 right-0 rounded-t-[16px] border-x-0 border-b-0'
          : 'top-3 right-3 w-[300px] rounded-[10px]',
      ].join(' ')}
    >
      {/* Mobile Drag Handle */}
      {isMobile && (
        <button
          type="button"
          onClick={() => setIsMinimized((prev) => !prev)}
          aria-label={isMinimized ? 'Expand viewshed controls' : 'Minimize viewshed controls'}
          className="w-full -mt-1.5 mb-0.5 py-1 flex justify-center cursor-pointer"
        >
          <span className="w-9 h-1 rounded-full bg-border-strong" />
        </button>
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Mountain size={15} className="text-good" />
          <h3 className="m-0 text-sm font-semibold text-ink tracking-tight">Viewshed</h3>
        </div>
        <div className="flex items-center gap-1.5">
          {isCalculating ? (
            <Badge tone="accent">
              <Loader2 size={11} className="animate-spin" />
              Running
            </Badge>
          ) : progress > 0 && hasObserver ? (
            <Badge tone="good">Ready</Badge>
          ) : (
            <Badge tone="neutral">Optical LOS</Badge>
          )}
          {isMobile && (
            <Button
              variant="ghost"
              size="iconSm"
              onClick={() => setIsMinimized((prev) => !prev)}
              aria-label={isMinimized ? 'Expand viewshed controls' : 'Minimize viewshed controls'}
            >
              {isMinimized ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </Button>
          )}
        </div>
      </div>

      {(!isMobile || !isMinimized) && (
        <>
          {/* Visible Area KPI Summary */}
          {viewshedStats && hasObserver && (
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2 rounded-[8px] bg-surface border border-border">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Visible Area
                </div>
                <div className="text-xs font-mono font-semibold text-good tabular-nums mt-0.5 select-text">
                  {isImperial
                    ? `${(viewshedStats.visibleKm2 * 0.386102).toFixed(1)} mi²`
                    : `${viewshedStats.visibleKm2.toFixed(1)} km²`}
                </div>
              </div>
              <div className="p-2 rounded-[8px] bg-surface border border-border">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  LOS Coverage
                </div>
                <div className="text-xs font-mono font-semibold text-ink tabular-nums mt-0.5 select-text">
                  {viewshedStats.visiblePct.toFixed(1)}%
                </div>
              </div>
            </div>
          )}

          {/* Max Distance Slider */}
          <div>
            <FieldLabel htmlFor="viewshed-dist" label="Max Radius" value={distDisplay} />
            <Slider
              id="viewshed-dist"
              ariaLabel="Viewshed Max Distance"
              min={1000}
              max={100000}
              step={1000}
              value={localDist}
              color="#22c55e"
              disabled={isCalculating}
              onChange={handleChange}
              onMouseUp={handleCommit}
              onTouchEnd={handleCommit}
            />
          </div>

          {/* Overlay Opacity */}
          <div>
            <FieldLabel
              htmlFor="viewshed-opacity"
              label="Overlay Opacity"
              value={`${Math.round(overlayOpacity * 100)}%`}
            />
            <Slider
              id="viewshed-opacity"
              ariaLabel="Overlay Opacity"
              min={0.15}
              max={1}
              step={0.05}
              value={overlayOpacity}
              onChange={(e) => setOverlayOpacity(Number(e.target.value))}
            />
          </div>

          {/* Show Shadows Toggle */}
          {setShowShadows && (
            <label className="flex items-center gap-2 cursor-pointer text-xs text-ink-secondary select-none">
              <input
                type="checkbox"
                checked={showShadows}
                onChange={(e) => setShowShadows(e.target.checked)}
                className="accent-accent w-3.5 h-3.5 cursor-pointer"
              />
              <span>Tint obstructed shadow areas</span>
            </label>
          )}

          {/* Recalculate */}
          <Button
            variant="subtle"
            size="sm"
            className="w-full"
            disabled={isCalculating || !hasObserver}
            onClick={onRecalculate}
          >
            {isCalculating ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <RefreshCw size={13} />
            )}
            <span>{isCalculating ? 'Calculating…' : 'Recalculate Viewshed'}</span>
          </Button>

          {/* Progress Strip */}
          {(isCalculating || (progress > 0 && hasObserver)) && (
            <div className="h-1 w-full bg-surface rounded-full overflow-hidden">
              {isCalculating ? (
                <div
                  className="h-full w-full bg-accent"
                  style={{ animation: 'meshrf-pulse 1.2s ease-in-out infinite' }}
                />
              ) : (
                <div className="h-full w-full bg-good transition-all duration-300" />
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default ViewshedControl;
