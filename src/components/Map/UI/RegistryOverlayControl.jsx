import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Loader2,
  RadioTower,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { getSourceColor } from '../../../utils/registryService';

const MAX_AGE_OPTIONS = [
  { value: 7, label: '7d' },
  { value: 30, label: '30d' },
  { value: 90, label: '90d' },
  { value: 0, label: 'All' },
];

/**
 * Toolbar toggle & filter popover for the Public Node Registry overlay.
 *
 * Renders nothing when the RF engine has no registry sources enabled
 * (`enabledSources.length === 0`). Only enabled sources are offered.
 */
const RegistryOverlayControl = ({
  enabledSources,
  overlayEnabled,
  onToggleOverlay,
  activeSourceIds,
  onToggleSource,
  infraOnly,
  onSetInfraOnly,
  maxAgeDays,
  onSetMaxAgeDays,
  nodeCount,
  truncated,
  sourcesStatus,
  loading,
  error,
  onRefresh,
}) => {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!filtersOpen) return undefined;
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setFiltersOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setFiltersOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [filtersOpen]);

  if (!enabledSources || enabledSources.length === 0) {
    return null;
  }

  const staleOrErroredSources = enabledSources.filter((src) => {
    const st = sourcesStatus?.[src.id]?.status;
    return activeSourceIds.includes(src.id) && (st === 'stale' || st === 'error');
  });

  const handleMainToggle = () => {
    if (overlayEnabled) {
      setFiltersOpen(false);
    }
    onToggleOverlay();
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center gap-1">
      {/* Main Overlay Toggle Button */}
      <button
        type="button"
        onClick={handleMainToggle}
        aria-pressed={overlayEnabled}
        title={
          overlayEnabled
            ? 'Hide public registry nodes'
            : 'Show public mesh nodes from enabled registries'
        }
        className={[
          'h-8 px-2.5 rounded-[8px] inline-flex items-center gap-1.5 text-xs font-semibold border shadow-island backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap',
          overlayEnabled
            ? 'bg-accent text-accent-fg border-transparent'
            : 'bg-panel text-ink-secondary border-border hover:text-ink hover:border-border-strong',
        ].join(' ')}
      >
        {loading ? (
          <Loader2 size={13} className="animate-spin shrink-0" />
        ) : (
          <RadioTower size={13} className="shrink-0" />
        )}
        <span>Public Nodes</span>
        {overlayEnabled && !error && (
          <span className="font-mono text-[10px] opacity-85 tabular-nums">
            ({nodeCount.toLocaleString()}
            {truncated ? '+' : ''})
          </span>
        )}
      </button>

      {/* Filter Popover Trigger (only while overlay is enabled) */}
      {overlayEnabled && (
        <button
          type="button"
          onClick={() => setFiltersOpen((prev) => !prev)}
          aria-expanded={filtersOpen}
          aria-label="Public node filters"
          title="Filter public node sources, node types, and age"
          className={[
            'relative h-8 w-8 rounded-[8px] inline-flex items-center justify-center border shadow-island backdrop-blur-md transition-colors cursor-pointer shrink-0',
            filtersOpen
              ? 'bg-surface text-accent border-border-strong'
              : 'bg-panel text-ink-secondary border-border hover:text-ink hover:border-border-strong',
          ].join(' ')}
        >
          <SlidersHorizontal size={13} />
          {staleOrErroredSources.length > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-warn"
            />
          )}
        </button>
      )}

      {/* Compact Status Pill for Zoom-In / Rate Limit / Error */}
      {overlayEnabled && error && (
        <div
          role="status"
          className={[
            'h-8 px-2.5 rounded-[8px] inline-flex items-center gap-1.5 text-[11px] font-medium border shadow-island backdrop-blur-md',
            error.code === 'AREA_TOO_LARGE' || error.code === 'RATE_LIMITED'
              ? 'bg-panel border-warn/50 text-warn'
              : 'bg-panel border-bad/50 text-bad',
          ].join(' ')}
        >
          <AlertTriangle size={12} className="shrink-0" />
          <span>{error.message}</span>
        </div>
      )}

      {/* Filter Popover */}
      {overlayEnabled && filtersOpen && (
        <div
          role="region"
          aria-label="Public node overlay filters"
          className="absolute left-0 top-10 z-[550] w-[280px] max-w-[calc(100vw-24px)] rounded-[10px] bg-panel-solid border border-border shadow-popover p-3 text-ink space-y-3"
        >
          {/* Enabled Sources */}
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1.5">
              Sources
            </div>
            <div className="space-y-1.5">
              {enabledSources.map((src) => {
                const checked = activeSourceIds.includes(src.id);
                const statusInfo = sourcesStatus?.[src.id];
                const color = getSourceColor(src.id);
                return (
                  <div key={src.id} className="space-y-0.5">
                    <label className="flex items-center justify-between gap-2 text-xs cursor-pointer select-none">
                      <span className="inline-flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleSource(src.id)}
                          className="accent-accent cursor-pointer"
                        />
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        <span className="font-medium text-ink truncate">
                          {src.label}
                        </span>
                      </span>

                      {checked && statusInfo && (
                        <span
                          className={[
                            'font-mono text-[10px] tabular-nums shrink-0',
                            statusInfo.status === 'error'
                              ? 'text-bad'
                              : statusInfo.status === 'stale'
                                ? 'text-warn'
                                : 'text-ink-muted',
                          ].join(' ')}
                        >
                          {statusInfo.status === 'error'
                            ? 'error'
                            : statusInfo.status === 'stale'
                              ? `${statusInfo.matched ?? 0} (stale)`
                              : `${statusInfo.matched ?? 0}`}
                        </span>
                      )}
                    </label>

                    {checked && statusInfo?.error && (
                      <div className="pl-6 text-[10px] text-warn break-words">
                        {statusInfo.status === 'stale'
                          ? `Using cached copy: ${statusInfo.error}`
                          : statusInfo.error}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Infrastructure Only Filter */}
          <div className="pt-2 border-t border-border">
            <label className="flex items-start gap-2 text-xs cursor-pointer select-none">
              <input
                type="checkbox"
                checked={infraOnly}
                onChange={(e) => onSetInfraOnly(e.target.checked)}
                className="mt-0.5 accent-accent cursor-pointer"
              />
              <div>
                <div className="font-medium text-ink">Infrastructure only</div>
                <div className="text-[10px] text-ink-muted leading-snug">
                  Repeaters, room servers &amp; routers. Uncheck to include
                  personal/home nodes.
                </div>
              </div>
            </label>
          </div>

          {/* Max Age Filter */}
          <div className="pt-2 border-t border-border">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1.5">
              Last Heard Within
            </div>
            <div className="grid grid-cols-4 gap-1">
              {MAX_AGE_OPTIONS.map((opt) => {
                const selected = maxAgeDays === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onSetMaxAgeDays(opt.value)}
                    className={[
                      'h-7 rounded-[6px] text-[11px] font-semibold border transition-colors cursor-pointer',
                      selected
                        ? 'bg-accent-soft text-accent border-accent/50'
                        : 'bg-surface text-ink-muted border-border hover:text-ink',
                    ].join(' ')}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer: Truncation notice & Refresh */}
          <div className="pt-2 border-t border-border flex items-center justify-between gap-2 text-[10px] text-ink-muted">
            <span className="min-w-0 truncate">
              {truncated
                ? `Capped at ${nodeCount.toLocaleString()} most recent — zoom in`
                : `${nodeCount.toLocaleString()} node${nodeCount === 1 ? '' : 's'} in view`}
            </span>
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[5px] bg-surface hover:bg-surface-hover text-ink-secondary hover:text-ink font-semibold transition-colors cursor-pointer shrink-0"
            >
              <RefreshCw size={11} className={loading ? 'animate-spin' : ''} />
              <span>Reload</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default RegistryOverlayControl;
