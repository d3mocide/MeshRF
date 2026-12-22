import React from 'react';

function SitesTab({ results, units, onCenter }) {
  return (
    <div className="overflow-y-auto flex-1 pr-1 space-y-2">
      {results.map((res, index) => {
        const connScore = res.connectivity_score ?? 0;
        const connMax = results.length - 1;
        const connClass =
          connMax === 0
            ? 'text-ink-muted'
            : connScore === connMax
              ? 'text-good'
              : connScore > 0
                ? 'text-warn'
                : 'text-bad';

        const uniquePct = res.unique_coverage_pct ?? 100;
        const uniqueClass =
          uniquePct >= 70 ? 'text-accent' : uniquePct >= 30 ? 'text-warn' : 'text-bad';

        return (
          <button
            key={index}
            type="button"
            onClick={() => onCenter(res)}
            className="w-full text-left p-3 rounded-[8px] bg-surface/60 border border-border hover:bg-surface hover:border-border-strong transition-colors cursor-pointer space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-xs text-ink flex items-center gap-2 truncate">
                {res.color && (
                  <span
                    title="Coverage color on map"
                    style={{ backgroundColor: res.color }}
                    className="inline-block w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-white/20"
                  />
                )}
                <span className="truncate">{res.name || `Site ${index + 1}`}</span>
              </span>
              <span className="text-[11px] font-mono text-ink-muted tabular-nums shrink-0 select-text">
                {res.lat.toFixed(4)}, {res.lon.toFixed(4)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Elevation
                </div>
                <div className="text-xs font-mono font-semibold text-ink tabular-nums">
                  {units === 'imperial'
                    ? `${(res.elevation * 3.28084).toFixed(1)} ft`
                    : `${res.elevation} m`}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Coverage
                </div>
                <div className="text-xs font-mono font-semibold text-accent tabular-nums">
                  {units === 'imperial'
                    ? `${(res.coverage_area_km2 * 0.386102).toFixed(2)} mi²`
                    : `${res.coverage_area_km2} km²`}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Unique
                </div>
                <div className={['text-xs font-mono font-semibold tabular-nums', uniqueClass].join(' ')}>
                  {uniquePct.toFixed(0)}%{' '}
                  <span className="text-[10px] text-ink-muted font-normal">
                    (
                    {units === 'imperial'
                      ? `${((res.marginal_coverage_km2 || 0) * 0.386102).toFixed(2)} mi²`
                      : `${(res.marginal_coverage_km2 || 0).toFixed(2)} km²`}
                    )
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Links
                </div>
                <div className={['text-xs font-mono font-semibold tabular-nums', connClass].join(' ')}>
                  {connScore}/{connMax} nodes
                </div>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

export default SitesTab;
