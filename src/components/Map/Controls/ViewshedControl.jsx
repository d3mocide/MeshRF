import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import { Mountain, RefreshCw, Loader2 } from 'lucide-react';
import { useUI } from '../../../context/UIContext';
import { Button, FieldLabel, Slider, Badge } from '../../ui';

const ViewshedControl = ({
  maxDist,
  setMaxDist,
  isCalculating,
  progress,
  onRecalculate,
  hasObserver = false,
  isMobile,
}) => {
  const { units } = useUI();
  const controlRef = useRef(null);
  const [draftDist, setDraftDist] = useState(null);
  const localDist = draftDist ?? maxDist;

  useEffect(() => {
    if (controlRef.current) {
      L.DomEvent.disableClickPropagation(controlRef.current);
      L.DomEvent.disableScrollPropagation(controlRef.current);
    }
  }, []);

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
      ref={controlRef}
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
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Mountain size={15} className="text-[#a855f7]" />
          <h3 className="m-0 text-sm font-semibold text-ink tracking-tight">Viewshed</h3>
        </div>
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
      </div>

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
          color="#a855f7"
          disabled={isCalculating}
          onChange={handleChange}
          onMouseUp={handleCommit}
          onTouchEnd={handleCommit}
        />
      </div>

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
    </div>
  );
};

export default ViewshedControl;
