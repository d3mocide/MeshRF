import React from 'react';
import { findMeshPaths, STATUS_LABELS } from '../../../../utils/meshTopology';
import { Badge } from '../../../ui';

const STATUS_TONE = {
  viable: 'good',
  degraded: 'warn',
  blocked: 'bad',
  unknown: 'neutral',
};

function TopologyTab({ results, interNodeLinks }) {
  const paths = findMeshPaths(results, interNodeLinks);

  const viableDirect = (interNodeLinks || []).filter((l) => l.status === 'viable').length;
  const degradedDirect = (interNodeLinks || []).filter((l) => l.status === 'degraded').length;
  const blockedDirect = (interNodeLinks || []).filter((l) => l.status === 'blocked').length;

  const multihopViable = paths.filter((p) => p.status !== 'blocked' && p.hops > 1).length;
  const totalPairs = paths.length;
  const reachable = paths.filter((p) => p.status !== 'blocked').length;

  const meshScore = totalPairs > 0 ? Math.round((reachable / totalPairs) * 100) : 0;
  const scoreClass =
    meshScore >= 80 ? 'text-good' : meshScore >= 50 ? 'text-warn' : 'text-bad';

  return (
    <div className="overflow-y-auto flex-1 pr-1 space-y-3">
      {/* Mesh Score */}
      <div className="p-3 rounded-[8px] bg-surface border border-border">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
          Mesh Connectivity Score
        </div>
        <div className={['text-2xl font-mono font-bold tabular-nums mt-0.5', scoreClass].join(' ')}>
          {meshScore}%
        </div>
        <div className="text-[11px] text-ink-muted mt-0.5">
          {reachable} of {totalPairs} node pair{totalPairs !== 1 ? 's' : ''} reachable
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'Viable', count: viableDirect, cls: 'text-good bg-good-soft border-good/30' },
          { label: 'Degraded', count: degradedDirect, cls: 'text-warn bg-warn-soft border-warn/30' },
          { label: 'Blocked', count: blockedDirect, cls: 'text-bad bg-bad-soft border-bad/30' },
        ].map(({ label, count, cls }) => (
          <div
            key={label}
            className={['rounded-[8px] border py-2 px-2 text-center', cls].join(' ')}
          >
            <div className="text-lg font-mono font-bold tabular-nums leading-tight">
              {count}
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-wider opacity-80">
              {label}
            </div>
          </div>
        ))}
      </div>

      {multihopViable > 0 && (
        <div className="px-2.5 py-2 rounded-[8px] bg-warn-soft border border-warn/30 text-xs text-warn">
          {multihopViable} blocked pair{multihopViable !== 1 ? 's' : ''} reachable via multi-hop relay
        </div>
      )}

      {paths.length > 0 && (
        <div className="space-y-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            All Paths
          </div>
          <div className="divide-y divide-border rounded-[8px] bg-surface/50 border border-border">
            {paths.map((p, i) => {
              const pathStr = p.path
                .map((idx) => results[idx]?.name || `Site ${idx + 1}`)
                .join(' → ');
              return (
                <div
                  key={i}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 text-xs"
                >
                  <span className="text-ink-secondary break-words min-w-0 flex-1">
                    {pathStr}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {p.hops > 1 && (
                      <span className="text-[10px] font-mono text-ink-muted">
                        {p.hops} hops
                      </span>
                    )}
                    <Badge tone={STATUS_TONE[p.status] || 'neutral'}>
                      {STATUS_LABELS[p.status] || p.status}
                    </Badge>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default TopologyTab;
