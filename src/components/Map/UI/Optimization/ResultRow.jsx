import React from 'react';
import { ChevronRight, Star } from 'lucide-react';
import { useUI } from '../../../../context/UIContext';

const ResultRow = ({ node, index, onCenter }) => {
  const { units } = useUI();
  const isImperial = units === 'imperial';

  const elevStr = isImperial
    ? `${Math.round(node.elevation * 3.28084)} ft`
    : `${Math.round(node.elevation)} m`;
  const promStr = isImperial
    ? `${Math.round(node.prominence * 3.28084)} ft`
    : `${Math.round(node.prominence)} m`;

  return (
    <button
      type="button"
      onClick={() => onCenter(node)}
      className="w-full text-left flex items-center gap-3 p-2.5 rounded-[8px] bg-surface/60 border border-border hover:bg-surface hover:border-border-strong transition-colors cursor-pointer mb-2"
    >
      <div className="w-7 h-7 shrink-0 rounded-full bg-accent-soft border border-accent/40 text-accent flex items-center justify-center text-xs font-mono font-bold tabular-nums">
        {index + 1}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-1.5">
          <span className="text-sm font-mono font-bold text-accent tabular-nums">
            {node.score}
          </span>
          <span className="text-[11px] text-ink-muted">Score</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-ink-secondary font-mono tabular-nums mt-0.5">
          <span>
            <span className="font-sans text-ink-muted">Elev:</span> {elevStr}
          </span>
          {node.prominence > 5 && (
            <span className="inline-flex items-center gap-0.5 text-warn text-[11px]">
              <Star size={10} className="fill-current" />
              Prom: {promStr}
            </span>
          )}
        </div>
        <div className="text-[10px] text-ink-muted font-mono tabular-nums mt-0.5 select-text">
          {node.lat.toFixed(5)}, {node.lon.toFixed(5)}
        </div>
      </div>

      <ChevronRight size={15} className="text-ink-muted shrink-0" />
    </button>
  );
};

export default ResultRow;
