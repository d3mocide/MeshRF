import React, { useEffect, useRef } from 'react';
import { Marker, Popup, Rectangle } from 'react-leaflet';
import L from 'leaflet';
import { Radio, RefreshCw, Loader2 } from 'lucide-react';
import { useRF } from '../../../context/RFContext';
import { GROUND_TYPES, toVariabilityParams } from '../../../context/EnvironmentContext';
import { Button, Badge, FieldLabel, Slider } from '../../ui';

const CoverageLayerManager = ({
  active,
  observer,
  setObserver,
  runAnalysis,
  isCalculating,
  bounds,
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

  const panelRef = useRef(null);

  useEffect(() => {
    if (panelRef.current) {
      L.DomEvent.disableClickPropagation(panelRef.current);
      L.DomEvent.disableScrollPropagation(panelRef.current);
    }
  }, [active, observer]);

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

  // Trigger RF Recalculation on Parameter Change.
  useEffect(() => {
    if (recalcTimestamp && active && observer) {
      const { lat, lng } = observer;
      const h = antennaHeight || 5.0;
      runAnalysis(lat, lng, h, 25000, buildRfParams());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recalcTimestamp]);

  if (!active) return null;

  const isImperial = units === 'imperial';
  const rxHeightDisplay = isImperial
    ? `${(rxHeight * 3.28084).toFixed(0)} ft`
    : `${rxHeight} m`;
  const rxHint = rxHeight <= 2 ? 'Handheld' : rxHeight <= 5 ? 'Vehicle' : 'Mast';
  const sensitivity = calculateSensitivity();

  const handleRecalculate = () => {
    if (!observer) return;
    runAnalysis(observer.lat, observer.lng, antennaHeight || 5.0, 25000, buildRfParams());
  };

  return (
    <>
      {observer && (
        <Marker
          position={observer}
          draggable={true}
          eventHandlers={{
            dragend: (e) => {
              const { lat, lng } = e.target.getLatLng();
              fetch('/api/get-elevation', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ lat, lon: lng }),
              })
                .then((res) => res.json())
                .then(() => {
                  const h = antennaHeight || 5.0;
                  setObserver({ lat, lng, height: h });
                  runAnalysis(lat, lng, h, 25000, buildRfParams());
                })
                .catch(() => {
                  const h = antennaHeight || 5.0;
                  setObserver({ lat, lng, height: h });
                  runAnalysis(lat, lng, h, 25000, buildRfParams());
                });
            },
          }}
        >
          <Popup>RF Transmitter (drag to move)</Popup>
        </Marker>
      )}

      {bounds && (
        <Rectangle
          bounds={bounds}
          pathOptions={{
            color: '#f97316',
            dashArray: '5, 5',
            fill: false,
            weight: 1.5,
          }}
        />
      )}

      {/* Cartographic Studio RF Coverage Inspector */}
      <div
        ref={panelRef}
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
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio size={15} className="text-[#f97316]" />
            <h3 className="m-0 text-sm font-semibold text-ink tracking-tight">RF Coverage</h3>
          </div>
          {isCalculating ? (
            <Badge tone="accent">
              <Loader2 size={11} className="animate-spin" />
              ITM WASM
            </Badge>
          ) : (
            <Badge tone={observer ? 'good' : 'neutral'}>ITM WASM</Badge>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="p-2 rounded-[8px] bg-surface border border-border">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              Rx Floor
            </div>
            <div className="text-xs font-mono font-semibold text-ink tabular-nums mt-0.5">
              {sensitivity.toFixed(1)} dBm
            </div>
          </div>
          <div className="p-2 rounded-[8px] bg-surface border border-border">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              Reliability
            </div>
            <div className="text-xs font-mono font-semibold text-accent tabular-nums mt-0.5">
              {variability.time}/{variability.loc}/{variability.sit}
            </div>
          </div>
        </div>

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

        <Button
          variant="subtle"
          size="sm"
          className="w-full"
          disabled={isCalculating || !observer}
          onClick={handleRecalculate}
        >
          {isCalculating ? (
            <Loader2 size={13} className="animate-spin" />
          ) : (
            <RefreshCw size={13} />
          )}
          <span>{isCalculating ? 'Running ITM Model…' : 'Recalculate Coverage'}</span>
        </Button>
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
