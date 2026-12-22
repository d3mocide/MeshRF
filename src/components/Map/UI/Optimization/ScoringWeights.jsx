import React from 'react';
import { SlidersHorizontal } from 'lucide-react';

const ScoringWeights = ({ weights, isMinimized }) => {
  if (!weights || isMinimized) return null;

  const fmtPct = (v) => `${Math.round((Number(v) || 0) * 100)}%`;

  return (
    <div className="p-2.5 rounded-[8px] bg-surface border border-border mb-3 shrink-0 space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
        <SlidersHorizontal size={12} className="text-accent" />
        <span>Scoring Weights</span>
      </div>
      <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
        <div>
          <span className="text-[#a855f7] font-sans font-semibold text-[11px]">Elev: </span>
          <span className="text-ink">{fmtPct(weights.elevation)}</span>
        </div>
        <div>
          <span className="text-[#f97316] font-sans font-semibold text-[11px]">Prom: </span>
          <span className="text-ink">{fmtPct(weights.prominence)}</span>
        </div>
        <div>
          <span className="text-good font-sans font-semibold text-[11px]">Fresnel: </span>
          <span className="text-ink">{fmtPct(weights.fresnel)}</span>
        </div>
      </div>
    </div>
  );
};

export default ScoringWeights;
