import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Popup } from 'maplibre-gl';
import { AlertTriangle, Clock, Crosshair, Radio, X } from 'lucide-react';
import { useMapLibre } from '../MapContext';
import {
  LOW_PRECISION_WARNING_M,
  formatAltitudeMsl,
  formatLastHeard,
  formatNodeKind,
  formatPrecision,
  formatRadioSummary,
  getSourceColor,
} from '../../../utils/registryService';

/**
 * Pure React inspector card body for a public registry node.
 *
 * All stranger-authored strings (`name`, `hw_model`, `kind`, `radio.*`) are
 * rendered strictly as React text children — never HTML — to prevent XSS.
 */
export const RegistryNodeDetails = ({
  node,
  sourceLabel,
  units = 'metric',
  onClose,
  onUseAsNode,
}) => {
  if (!node) return null;

  const precisionM = Number.isFinite(node.position_precision_m)
    ? node.position_precision_m
    : null;
  const precisionText = formatPrecision(precisionM, units);
  const hasLowPrecision =
    precisionM !== null && precisionM >= LOW_PRECISION_WARNING_M;
  const lastHeard = formatLastHeard(node.last_heard);
  const radioSummary = formatRadioSummary(node.radio);
  const altitudeText = formatAltitudeMsl(node.altitude_m, units);
  const sourceColor = getSourceColor(node.source);
  const displayName = node.name || 'Unnamed node';

  return (
    <div className="text-ink w-full space-y-2.5">
      {/* Header: plain-text node name + close */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: sourceColor }}
            />
            <h3 className="m-0 text-sm font-bold text-ink leading-snug break-words">
              {displayName}
            </h3>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-[5px] text-[10px] font-semibold bg-surface border border-border text-ink-secondary">
              {sourceLabel || node.source}
            </span>
            <span className="inline-flex items-center px-1.5 py-0.5 rounded-[5px] text-[10px] font-semibold bg-surface border border-border text-ink-secondary">
              {formatNodeKind(node.kind)}
            </span>
            {!node.infrastructure && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-[5px] text-[10px] font-semibold bg-warn-soft border border-warn/35 text-warn">
                Personal
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close node details"
          className="h-6 w-6 shrink-0 rounded-[6px] inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface transition-colors cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      {/* Low position accuracy warning (e.g. Meshtastic +/-2.9 km blur) */}
      {hasLowPrecision && (
        <div className="p-2 rounded-[7px] bg-warn-soft border border-warn/35 flex items-start gap-1.5 text-[11px] text-warn leading-snug">
          <AlertTriangle size={13} className="shrink-0 mt-0.5" />
          <span>
            Position is blurred ({precisionText}). Too coarse for reliable
            line-of-sight link planning.
          </span>
        </div>
      )}

      {/* Telemetry / Metadata Rows */}
      <div className="space-y-1.5 text-[11px] text-ink-secondary">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-ink-muted shrink-0">
            <Crosshair size={12} />
            Uncertainty
          </span>
          <span
            className={[
              'font-mono font-semibold tabular-nums',
              hasLowPrecision ? 'text-warn' : 'text-ink',
            ].join(' ')}
          >
            {precisionText || 'Unknown'}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-ink-muted shrink-0">
            <Clock size={12} />
            Last heard
          </span>
          <span
            title={lastHeard.absolute || undefined}
            className={[
              'font-mono tabular-nums text-right',
              lastHeard.isStale ? 'text-warn font-semibold' : 'text-ink',
            ].join(' ')}
          >
            {lastHeard.relative}
            {lastHeard.absolute && (
              <span className="text-[10px] text-ink-muted font-normal ml-1.5">
                ({lastHeard.absolute})
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-ink-muted shrink-0">Position</span>
          <span className="font-mono text-[10px] text-ink tabular-nums select-text">
            {node.lat.toFixed(5)}, {node.lon.toFixed(5)}
          </span>
        </div>

        {radioSummary && (
          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-ink-muted shrink-0">
              <Radio size={12} />
              Radio
            </span>
            <span className="font-mono text-[10px] text-ink text-right break-words">
              {radioSummary}
            </span>
          </div>
        )}

        {node.hw_model && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink-muted shrink-0">Hardware</span>
            <span className="font-mono text-[10px] text-ink text-right break-words">
              {node.hw_model}
            </span>
          </div>
        )}

        {altitudeText && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-ink-muted shrink-0">GPS altitude</span>
            <span className="font-mono text-[10px] text-ink-muted text-right">
              {altitudeText} (not antenna height)
            </span>
          </div>
        )}
      </div>

      {/* Link Endpoint Actions */}
      <div className="pt-2 border-t border-border space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onUseAsNode('A', node)}
            className="h-8 px-2.5 rounded-[7px] bg-surface hover:bg-surface-hover border border-border hover:border-good/60 text-xs font-semibold text-ink inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-good shrink-0" />
            <span>Use as Node A</span>
          </button>

          <button
            type="button"
            onClick={() => onUseAsNode('B', node)}
            className="h-8 px-2.5 rounded-[7px] bg-surface hover:bg-surface-hover border border-border hover:border-bad/60 text-xs font-semibold text-ink inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-bad shrink-0" />
            <span>Use as Node B</span>
          </button>
        </div>
        <div className="text-[10px] text-ink-muted text-center">
          Antenna height AGL will be requested before placing
        </div>
      </div>
    </div>
  );
};

/**
 * Anchors the registry node inspector to the clicked coordinate via a MapLibre
 * Popup (rendered with React Portal so no HTML string interpolation ever occurs),
 * or as a bottom sheet on mobile viewports.
 */
const RegistryNodeCard = ({
  node,
  enabledSources,
  units,
  isMobile,
  onClose,
  onUseAsNode,
}) => {
  const { map } = useMapLibre();
  const [popupContainer] = useState(() => {
    if (typeof document === 'undefined') return null;
    const el = document.createElement('div');
    el.className = 'w-[286px] max-w-[82vw]';
    return el;
  });

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!map || !node || isMobile || !popupContainer) return undefined;

    const popup = new Popup({
      offset: 14,
      closeButton: false,
      closeOnClick: false,
      maxWidth: '330px',
    })
      .setLngLat([node.lon, node.lat])
      .setDOMContent(popupContainer)
      .addTo(map);

    const handleClose = () => onCloseRef.current?.();
    popup.on('close', handleClose);

    return () => {
      popup.off('close', handleClose);
      popup.remove();
    };
  }, [map, node, isMobile, popupContainer]);

  if (!node) return null;

  const sourceLabel =
    enabledSources?.find((s) => s.id === node.source)?.label || node.source;

  const content = (
    <RegistryNodeDetails
      node={node}
      sourceLabel={sourceLabel}
      units={units}
      onClose={onClose}
      onUseAsNode={onUseAsNode}
    />
  );

  if (isMobile) {
    return (
      <div
        role="dialog"
        aria-label="Public node details"
        style={{ paddingBottom: 'calc(16px + var(--safe-area-bottom))' }}
        className="fixed bottom-0 left-0 right-0 z-[620] p-4 rounded-t-[16px] bg-panel backdrop-blur-md border-t border-border shadow-island"
      >
        {content}
      </div>
    );
  }

  if (!popupContainer) return null;
  return createPortal(content, popupContainer);
};

export default RegistryNodeCard;
