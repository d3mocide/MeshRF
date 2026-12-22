import React from 'react';
import { Badge } from '../../ui';

const BatchNodesList = ({ nodes, selectedNodes, onNodeSelect, onCenter }) => {
  return (
    <div
      className="overflow-y-auto max-h-[260px] flex-1 pr-1 mb-2.5 space-y-1.5"
      onWheel={(e) => e.stopPropagation()}
    >
      {nodes.map((node) => {
        const selection = selectedNodes?.find((s) => s?.id === node.id);
        const isSelected = !!selection;
        const role = selection?.role;

        return (
          <button
            key={node.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onNodeSelect) onNodeSelect(node);
              else onCenter(node);
            }}
            className={[
              'w-full text-left flex items-center justify-between gap-2 p-2.5 rounded-[8px] border transition-colors cursor-pointer',
              isSelected
                ? 'bg-accent-soft border-border-strong'
                : 'bg-surface/60 border-border hover:bg-surface hover:border-border-strong/60',
            ].join(' ')}
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-ink truncate">{node.name}</div>
              <div className="text-[11px] font-mono text-ink-muted tabular-nums mt-0.5 select-text">
                {node.lat.toFixed(5)}, {node.lng.toFixed(5)}
              </div>
            </div>
            {isSelected && (
              <Badge tone={role === 'TX' ? 'good' : 'bad'}>{role}</Badge>
            )}
          </button>
        );
      })}
    </div>
  );
};

export default BatchNodesList;
