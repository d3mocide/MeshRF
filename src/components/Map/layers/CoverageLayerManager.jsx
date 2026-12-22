import React, { useEffect, useMemo, useState } from 'react';
import * as turf from '@turf/turf';
import { Radio, RefreshCw, Loader2, ChevronDown, ChevronUp, AlertCircle } from 'lucide-react';
import { useRF } from '../../../context/RFContext';
import { GROUND_TYPES, toVariabilityParams } from '../../../context/EnvironmentContext';
import { MapMarker, useMapGeoJSON, useMapLibre } from '../MapContext';
import { Button, Badge, FieldLabel, Slider } from '../../ui';

const RING_LAYERS = [
  {
    id: 'meshrf-rf-bounds-line',
    type: 'line',
    paint: {
      'line-color': '#f97316',
      'line-width': 1.5,
      'line-dasharray': [5, 4],
      'line-opacity': 0.8,
    },
  },
];

const TX_PIN_HTML = `<div style="
  width:18px;height:18px;border-radius:50%;
  background:#f97316;border:2.5px solid #ffffff;
  box-shadow:0 0 0 4px rgba(249,115,22,0.32), 0 2px 6px rgba(0,0,0,0.5);
"></div>`;

const LEGEND_STOPS = [
  { label: 'Poor', margin: '−8', color: '#9333ea' },
  { label: 'Marg', margin: '0', color: '#f97316' },
  { label: 'Fair', margin: '+5', color: '#facc15' },
  { label: 'Good', margin: '+10', color: '#84cc16' },
  { label: 'Exc', margin: '+20', color: '#22c55e' },
];

const CoverageLayerManager = ({
  active,
  observer,
  setObserver,
  runAnalysis,
  isCalculating,
  maxDist = 25000,
  setMaxDist,
  cellM = null,
  error = null,
}) => {
  const {
    freq,
    txPower,
    antennaGain,
    cableLoss,
    nodeConfigs,
    calculateSensitivity,
    bw,
    sf,
    cr,
    rxHeight,
    setRxHeight,
    groundType,
    climate,
    variability,
    antennaHeight,
    recalcTimestamp,
    units,
    isMobile,
  } = useRF();

  const { overlayOpacity, setOverlayOpacity } = useMapLibre();
  const [isMinimized, setIsMinimized] = useState(false);
  const [draftDist, setDraftDist] = useState(null);
  const localDist = draftDist ?? maxDist;

  const buildRfParams = () => {
    const currentSensitivity = calculateSensitivity();
    const ground = GROUND_TYPES[groundType] || GROUND_TYPES['Average Ground'];
    return {
      freq,
      txPower,
      txGain: antennaGain,
      txLoss: cableLoss,
      rxLoss: 0,
      rxGain: nodeConfigs.B.antennaGain || 2.15,
      rxSensitivity: currentSensitivity,
      bw,
      sf,
      cr,
      rxHeight,
      epsilon: ground.epsilon,
      sigma: ground.sigma,
      climate,
      ...toVariabilityParams(variability),
    };
  };

  useEffect(() => {
    if (recalcTimestamp && active && observer) {
      const { lat, lng } = observer;
      const h = antennaHeight || 5.0;
      runAnalysis(lat, lng, h, maxDist, buildRfParams());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recalcTimestamp]);

  // Live circular radius guide on map (updates smoothly while dragging Max Radius slider)
  const radiusGeoJSON = useMemo(() => {
    if (!active || !observer || !localDist) {
      return { type: 'FeatureCollection', features: [] };
    }
    const circle = turf.circle([observer.lng, observer.lat], localDist / 1000, {
      steps: 72,
      units: 'kilometers',
    });
    return { type: 'FeatureCollection', features: [circle] };
  }, [active, observer, localDist]);

  useMapGeoJSON('meshrf-rf-bounds', radiusGeoJSON, RING_LAYERS);

  if (!active) return null;

  const isImperial = units === 'imperial';
  const distDisplay = isImperial
    ? `${(localDist / 1609.34).toFixed(1)} mi`
    : `${(localDist / 1000).toFixed(1)} km`;
  const cellDisplay =
    typeof cellM === 'number' && Number.isFinite(cellM) && cellM > 0
      ? isImperial
        ? `${Math.round(cellM * 3.28084)} ft cells`
        : `${Math.round(cellM)} m cells`
      : null;
  const rxHeightDisplay = isImperial
    ? `${(rxHeight * 3.28084).toFixed(0)} ft`
    : `${rxHeight} m`;
  const rxHint = rxHeight <= 2 ? 'Handheld' : rxHeight <= 5 ? 'Vehicle' : 'Mast';
  const sensitivity = calculateSensitivity();

  const handleRecalculate = (distOverride) => {
    if (!observer) return;
    const distToUse = typeof distOverride === 'number' ? distOverride : maxDist;
    runAnalysis(observer.lat, observer.lng, antennaHeight || 5.0, distToUse, buildRfParams());
  };

  const handleDistCommit = () => {
    if (draftDist === null) return;
    const committed = draftDist;
    setDraftDist(null);
    if (setMaxDist) setMaxDist(committed);
    if (observer && !isCalculating) {
      handleRecalculate(committed);
    }
  };

  return (
    <>
      {observer && (
        <MapMarker
          lat={observer.lat}
          lng={observer.lng}
          html={TX_PIN_HTML}
          draggable={true}
          popupHtml="<strong>RF Transmitter</strong><div style='font-size:11px;opacity:.7'>Drag to move</div>"
          onDragEnd={({ lat, lng }) => {
            const h = antennaHeight || 5.0;
            setObserver({ lat, lng, height: h });
            runAnalysis(lat, lng, h, maxDist, buildRfParams());
          }}
        />
      )}

      {/* Cartographic Studio RF Coverage Inspector */}
      <div
        style={{
          paddingBottom: isMobile ? 'calc(16px + var(--safe-area-bottom))' : '16px',
        }}
        className={[
          'fixed z-[600] bg-panel backdrop-blur-md border border-border shadow-island text-ink p-4 space-y-3',
          isMobile
            ? 'bottom-0 left-0 right-0 max-h-[78dvh] overflow-y-auto rounded-t-[16px] border-x-0 border-b-0'
            : 'top-3 right-3 w-[300px] max-h-[calc(100dvh-24px)] overflow-y-auto rounded-[10px]',
        ].join(' ')}
      >
        {/* Mobile Drag Handle */}
        {isMobile && (
          <button
            type="button"
            onClick={() => setIsMinimized((prev) => !prev)}
            aria-label={isMinimized ? 'Expand RF coverage controls' : 'Minimize RF coverage controls'}
            className="w-full -mt-1.5 mb-0.5 py-1 flex justify-center cursor-pointer"
          >
            <span className="w-9 h-1 rounded-full bg-border-strong" />
          </button>
        )}

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio size={15} className="text-[#f97316]" />
            <h3 className="m-0 text-sm font-semibold text-ink tracking-tight">RF Coverage</h3>
          </div>
          <div className="flex items-center gap-1.5">
            {error ? (
              <Badge tone="bad">Error</Badge>
            ) : isCalculating ? (
              <Badge tone="accent">
                <Loader2 size={11} className="animate-spin" />
                Running
              </Badge>
            ) : (
              <Badge tone={observer ? 'good' : 'neutral'}>ITM</Badge>
            )}
            {isMobile && (
              <Button
                variant="ghost"
                size="iconSm"
                onClick={() => setIsMinimized((prev) => !prev)}
                aria-label={
                  isMinimized ? 'Expand RF coverage controls' : 'Minimize RF coverage controls'
                }
              >
                {isMinimized ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </Button>
            )}
          </div>
        </div>

        {/* Error Display (WASM load / missing elevation / backend errors) */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 p-2.5 rounded-[8px] bg-bad-soft border border-bad/40 text-xs text-bad leading-snug"
          >
            <AlertCircle size={14} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {(!isMobile || !isMinimized) && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2 rounded-[8px] bg-surface border border-border">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Rx Floor
                </div>
                <div className="text-xs font-mono font-semibold text-ink tabular-nums mt-0.5 select-text">
                  {sensitivity.toFixed(1)} dBm
                </div>
              </div>
              <div className="p-2 rounded-[8px] bg-surface border border-border">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Reliability
                </div>
                <div className="text-xs font-mono font-semibold text-accent tabular-nums mt-0.5 select-text">
                  {variability.time}/{variability.loc}/{variability.sit}
                </div>
              </div>
            </div>

            {/* Max Coverage Radius */}
            <div>
              <FieldLabel htmlFor="rf-panel-radius" label="Max Radius" value={distDisplay} />
              <Slider
                id="rf-panel-radius"
                ariaLabel="RF Coverage Max Radius"
                min={2000}
                max={100000}
                step={1000}
                value={localDist}
                color="#f97316"
                disabled={isCalculating}
                onChange={(e) => setDraftDist(Number(e.target.value))}
                onMouseUp={handleDistCommit}
                onTouchEnd={handleDistCommit}
                onKeyUp={handleDistCommit}
              />
            </div>

            {/* Receiver Height */}
            <div>
              <FieldLabel
                htmlFor="rf-panel-rx-height"
                label="Receiver Height"
                value={rxHeightDisplay}
                hint={`· ${rxHint}`}
              />
              <Slider
                id="rf-panel-rx-height"
                ariaLabel="Receiver Height"
                min={1}
                max={30}
                step={1}
                value={rxHeight}
                color="var(--signal-good)"
                disabled={isCalculating}
                onChange={(e) => setRxHeight(Number(e.target.value))}
              />
            </div>

            {/* Overlay Opacity */}
            <div>
              <FieldLabel
                htmlFor="rf-panel-opacity"
                label="Overlay Opacity"
                value={`${Math.round(overlayOpacity * 100)}%`}
              />
              <Slider
                id="rf-panel-opacity"
                ariaLabel="Overlay Opacity"
                min={0.15}
                max={1}
                step={0.05}
                value={overlayOpacity}
                onChange={(e) => setOverlayOpacity(Number(e.target.value))}
              />
            </div>

            {/* Signal Quality Margin Legend (visible on desktop & mobile) */}
            <div className="p-2.5 rounded-[8px] bg-surface border border-border space-y-1.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="font-semibold uppercase tracking-wider text-ink-muted">
                  Link Margin
                </span>
                <span className="font-mono text-ink-muted tabular-nums">
                  {cellDisplay || 'dB above Rx floor'}
                </span>
              </div>
              <div
                aria-hidden="true"
                className="h-2 w-full rounded-full"
                style={{
                  background:
                    'linear-gradient(90deg, #9333ea 0%, #f97316 28%, #facc15 55%, #84cc16 78%, #22c55e 100%)',
                }}
              />
              <div className="grid grid-cols-5 text-center text-[9.5px] leading-tight">
                {LEGEND_STOPS.map((s) => (
                  <div key={s.label}>
                    <div className="font-mono text-ink-secondary tabular-nums">{s.margin}</div>
                    <div className="text-ink-muted">{s.label}</div>
                  </div>
                ))}
              </div>
            </div>

            <Button
              variant="subtle"
              size="sm"
              className="w-full"
              disabled={isCalculating || !observer}
              onClick={() => handleRecalculate()}
            >
              {isCalculating ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <RefreshCw size={13} />
              )}
              <span>{isCalculating ? 'Running ITM Model…' : 'Recalculate Coverage'}</span>
            </Button>

            {/* Progress Strip */}
            {(isCalculating || observer) && (
              <div className="h-1 w-full bg-surface rounded-full overflow-hidden">
                {isCalculating ? (
                  <div
                    className="h-full w-full bg-accent"
                    style={{ animation: 'meshrf-pulse 1.2s ease-in-out infinite' }}
                  />
                ) : (
                  <div className="h-full w-full bg-[#f97316]/80 transition-all duration-300" />
                )}
              </div>
            )}
          </>
        )}
      </div>

      {/* Centered Calculation Pill */}
      {isCalculating && (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[750] rounded-[14px] bg-panel backdrop-blur-md border border-border-strong shadow-popover px-6 py-5 text-center flex flex-col items-center gap-2.5 min-w-[260px]">
          <Loader2 size={28} className="text-accent animate-spin" />
          <div className="text-sm font-semibold text-ink tracking-tight">
            Calculating RF Coverage
          </div>
          <div className="text-xs text-ink-muted">
            Running Longley-Rice ITM propagation model…
          </div>
        </div>
      )}
    </>
  );
};

export default CoverageLayerManager;
