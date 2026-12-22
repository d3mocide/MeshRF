import React from 'react';
import { X } from 'lucide-react';

const NodeListTable = ({ nodes, onRemove }) => {
  return (
    <div className="flex flex-col gap-1.5 mb-3 max-h-[calc(100dvh-340px)] min-h-[72px] overflow-y-auto pr-1">
      {nodes.length === 0 && (
        <div className="text-center text-ink-muted py-5 px-3 border border-dashed border-border rounded-[8px] text-xs">
          Click the map or enter coordinates to add candidate sites
        </div>
      )}

      {nodes.map((node) => (
        <div
          key={node.id}
          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-[8px] bg-surface/60 border border-border"
        >
          <div className="min-w-0">
            <div className="font-semibold text-xs text-ink truncate">{node.name}</div>
            <div className="text-[11px] text-ink-muted font-mono tabular-nums select-text">
              {node.lat.toFixed(4)}, {node.lon.toFixed(4)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => onRemove(node.id)}
            aria-label={`Remove ${node.name}`}
            className="text-ink-muted hover:text-bad p-1 rounded transition-colors cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
};

export default NodeListTable;
