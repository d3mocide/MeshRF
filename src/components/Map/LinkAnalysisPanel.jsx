import React, { useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Info, AlertTriangle, Loader2 } from 'lucide-react';
import LinkProfileChart from './LinkProfileChart';
import { calculateBullingtonDiffraction, getHataValidity } from '../../utils/rfMath';
import { useRF } from '../../context/RFContext';
import { useDraggablePanel } from '../../hooks/useDraggablePanel';
import { Select, FieldLabel } from '../ui';

import LinkStatusIndicator from './UI/LinkStatusIndicator';
import LinkBudgetDisplay from './UI/LinkBudgetDisplay';
import ModelComparisonTable from './UI/ModelComparisonTable';

const LinkAnalysisPanel = ({
  nodes,
  linkStats,
  budget,
  distance,
  units,
  propagationSettings,
  setPropagationSettings,
  onHoverPoint,
}) => {
  const { nodeConfigs, freq } = useRF();
  const h1 = parseFloat(nodeConfigs.A.antennaHeight);
  const h2 = parseFloat(nodeConfigs.B.antennaHeight);

  const { isMobile, panelSize, isResizing, handleMouseDown } = useDraggablePanel(390, null);
  const [isMinimized, setIsMinimized] = useState(false);
  const [showModelHelp, setShowModelHelp] = useState(false);
  const panelRef = useRef(null);

  if (nodes.length !== 2) return null;

  const isImperial = units === 'imperial';
  const distDisplay = isImperial
    ? `${(distance * 0.621371).toFixed(2)} mi`
    : `${distance.toFixed(2)} km`;
  const clearanceVal = linkStats.minClearance;
  const clearanceDisplay = isImperial
    ? `${(clearanceVal * 3.28084).toFixed(1)} ft`
    : `${clearanceVal} m`;

  let diffractionLoss = 0;
  if (linkStats.profileWithStats) {
    diffractionLoss = calculateBullingtonDiffraction(
      linkStats.profileWithStats,
      freq,
      h1,
      h2
    );
  }
  const margin = budget ? budget.margin : 0;

  const quality = linkStats.linkQuality || 'Obstructed (-)';
  let statusTone = 'bad';
  let statusColor = '#f87171';
  let statusText = 'NO SIGNAL';

  if (margin >= 10) {
    statusTone = 'good';
    statusColor = '#4ade80';
    statusText = 'EXCELLENT';
  } else if (margin >= 5) {
    statusTone = 'good';
    statusColor = '#4ade80';
    statusText = 'GOOD';
  } else if (margin >= 0) {
    statusTone = 'warn';
    statusColor = '#facc15';
    statusText = 'FAIR';
  } else if (margin >= -10) {
    statusTone = 'warn';
    statusColor = '#f59e0b';
    statusText = 'MARGINAL';
  }

  if (quality.includes('Obstructed')) {
    statusTone = 'bad';
    statusColor = '#f87171';
    statusText = 'OBSTRUCTED';
  } else if (diffractionLoss > 10) {
    statusTone = 'bad';
    statusColor = '#f87171';
    statusText = 'DIFFRACTED';
  }

  const isHataModel = propagationSettings?.model?.toLowerCase() === 'hata';
  const hataValidity = isHataModel
    ? getHataValidity({
        distanceKm: distance,
        freqMHz: freq,
        txHeightM: h1,
        rxHeightM: h2,
        environment: propagationSettings?.environment,
      })
    : null;

  const chartHeight =
    !isMobile && panelSize.height !== null
      ? Math.max(145, panelSize.height - 420)
      : 165;
  const chartWidth = Math.max(260, (isMobile ? window.innerWidth - 40 : panelSize.width) - 36);

  return (
    <div
      ref={panelRef}
      style={{
        width: isMobile ? '100%' : `${panelSize.width}px`,
        height: isMobile ? 'auto' : panelSize.height !== null ? `${panelSize.height}px` : 'auto',
        maxHeight: isMobile ? (isMinimized ? '72px' : '82dvh') : 'calc(100dvh - 24px)',
        paddingBottom: isMobile ? 'calc(16px + var(--safe-area-bottom))' : '16px',
        transition: isResizing ? 'none' : 'max-height 0.25s ease-out',
      }}
      className={[
        'fixed z-[600] flex flex-col bg-panel backdrop-blur-md border border-border shadow-island text-ink p-4 overflow-y-auto overflow-x-hidden',
        isMobile
          ? 'bottom-0 left-0 right-0 rounded-t-[16px] border-x-0 border-b-0'
          : 'top-3 right-3 rounded-[10px]',
      ].join(' ')}
    >
      {showModelHelp && (
        <ModelComparisonTable onClose={() => setShowModelHelp(false)} />
      )}

      <LinkStatusIndicator
        isMobile={isMobile}
        isMinimized={isMinimized}
        setIsMinimized={setIsMinimized}
        statusTone={statusTone}
        statusText={statusText}
        margin={margin}
      />

      {!isMinimized && (nodes[0]?.name || nodes[1]?.name) && (
        <div className="mb-2.5 px-2.5 py-1.5 rounded-[7px] bg-surface/60 border border-border flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-secondary shrink-0">
          <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
            <span className="w-2 h-2 rounded-full bg-good shrink-0" />
            <span className="font-semibold text-ink shrink-0">A:</span>
            <span className="truncate">{nodes[0]?.name || 'Custom point'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 min-w-0 max-w-full">
            <span className="w-2 h-2 rounded-full bg-bad shrink-0" />
            <span className="font-semibold text-ink shrink-0">B:</span>
            <span className="truncate">{nodes[1]?.name || 'Custom point'}</span>
          </span>
        </div>
      )}

      {!isMinimized && (
        <>
          {/* Desktop bottom-left resize corner */}
          {!isMobile && (
            <div
              onMouseDownCapture={(e) =>
                handleMouseDown(e, panelRef.current?.getBoundingClientRect().height)
              }
              title="Drag to resize panel"
              className="absolute bottom-0 left-0 w-5 h-5 cursor-sw-resize z-10 opacity-40 hover:opacity-90 transition-opacity"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(45deg, transparent, transparent 3px, var(--text-muted) 3px, var(--text-muted) 4px)',
                clipPath: 'polygon(0 100%, 100% 100%, 0 0)',
                borderBottomLeftRadius: '10px',
              }}
            />
          )}

          {/* Propagation Model Controls */}
          {propagationSettings && (
            <div className="p-2.5 rounded-[8px] bg-surface/60 border border-border mb-3 space-y-2 shrink-0">
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <FieldLabel htmlFor="prop-model" label="Propagation Model" />
                  <Select
                    id="prop-model"
                    value={propagationSettings.model || 'itm_wasm'}
                    onChange={(e) =>
                      setPropagationSettings((prev) => ({
                        ...prev,
                        model: e.target.value,
                      }))
                    }
                  >
                    <option value="itm_wasm">Longley-Rice ITM (WASM)</option>
                    <option value="bullington">Bullington (Terrain)</option>
                    <option value="hata">Okumura-Hata / COST 231</option>
                    <option value="fspl">Free Space (FSPL)</option>
                  </Select>
                </div>

                <button
                  type="button"
                  onClick={() => setShowModelHelp(true)}
                  title="Propagation model comparison guide"
                  aria-label="Propagation model guide"
                  className="h-8 px-2.5 rounded-[8px] bg-surface border border-border text-xs font-medium text-ink-secondary hover:text-accent hover:border-border-strong inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                >
                  <Info size={13} />
                  <span>Guide</span>
                </button>
              </div>

              {isHataModel && (
                <div>
                  <FieldLabel htmlFor="prop-env" label="Hata Clutter Environment" />
                  <Select
                    id="prop-env"
                    value={propagationSettings.environment}
                    onChange={(e) =>
                      setPropagationSettings((prev) => ({
                        ...prev,
                        environment: e.target.value,
                      }))
                    }
                  >
                    <option value="urban_small">Urban (Small / Medium)</option>
                    <option value="urban_large">Urban (Large)</option>
                    <option value="suburban">Suburban</option>
                    <option value="rural">Rural / Open</option>
                  </Select>
                </div>
              )}

              {hataValidity && hataValidity.warnings.length > 0 && (
                <div className="p-2 rounded-[6px] bg-warn-soft border border-warn/35 space-y-1 max-h-20 overflow-y-auto">
                  {hataValidity.warnings.map((warning) => (
                    <div
                      key={warning}
                      className="flex items-start gap-1.5 text-[11px] text-warn leading-snug"
                    >
                      <AlertTriangle size={12} className="shrink-0 mt-0.5" />
                      <span>{warning}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* KPI Telemetry Grid */}
          <LinkBudgetDisplay
            distDisplay={distDisplay}
            margin={margin}
            statusTone={statusTone}
            budget={budget}
            clearanceDisplay={clearanceDisplay}
            diffractionLoss={diffractionLoss}
          />

          {/* Interactive Terrain & Path Profile */}
          <div className="flex-1 flex flex-col min-h-[195px] shrink-0">
            {linkStats.loading ? (
              <div className="flex-1 min-h-[140px] rounded-[8px] bg-surface border border-border flex items-center justify-center gap-2 text-xs text-ink-muted">
                <Loader2 size={15} className="animate-spin text-accent" />
                <span>Sampling terrain elevation…</span>
              </div>
            ) : (
              <LinkProfileChart
                profileWithStats={linkStats.profileWithStats}
                width={chartWidth}
                height={chartHeight}
                units={units}
                margin={margin}
                losColor={statusColor}
                onHoverPoint={onHoverPoint}
              />
            )}
          </div>

          {/* Compact Legend */}
          <div className="mt-2.5 pt-2 border-t border-border flex items-center justify-between text-[11px] text-ink-muted shrink-0">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-good inline-block" />
                LOS
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#a67c52] inline-block" />
                Terrain
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full border border-dashed border-accent inline-block" />
                1st Fresnel
              </span>
            </div>
            <span className="font-mono text-[10px]">
              {freq} MHz
            </span>
          </div>
        </>
      )}
    </div>
  );
};

LinkAnalysisPanel.propTypes = {
  nodes: PropTypes.arrayOf(
    PropTypes.shape({
      lat: PropTypes.number.isRequired,
      lng: PropTypes.number.isRequired,
    })
  ).isRequired,
  linkStats: PropTypes.shape({
    isObstructed: PropTypes.bool,
    minClearance: PropTypes.number,
    linkQuality: PropTypes.string,
    profileWithStats: PropTypes.array,
    loading: PropTypes.bool,
  }).isRequired,
  budget: PropTypes.object,
  distance: PropTypes.number.isRequired,
  units: PropTypes.oneOf(['metric', 'imperial']),
  propagationSettings: PropTypes.shape({
    model: PropTypes.string,
    environment: PropTypes.string,
  }),
  setPropagationSettings: PropTypes.func,
  onHoverPoint: PropTypes.func,
};

export default LinkAnalysisPanel;
