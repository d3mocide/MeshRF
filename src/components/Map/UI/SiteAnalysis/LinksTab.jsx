import React from 'react';
import { STATUS_LABELS } from '../../../../utils/meshTopology';
import { Badge } from '../../../ui';

const STATUS_TONE = {
  viable: 'good',
  degraded: 'warn',
  blocked: 'bad',
  unknown: 'neutral',
};

const BORDER_ACCENT = {
  viable: 'border-l-good',
  degraded: 'border-l-warn',
  blocked: 'border-l-bad',
  unknown: 'border-l-border',
};

function LinksTab({ results, interNodeLinks, units }) {
  if (!interNodeLinks || interNodeLinks.length === 0) {
    return (
      <div className="text-ink-muted text-center py-8 text-xs">
        {results.length < 2
          ? 'Add at least 2 sites to see link analysis.'
          : 'No link data available.'}
      </div>
    );
  }

  const sortedLinks = [...interNodeLinks].sort((a, b) => {
    const order = { viable: 0, degraded: 1, blocked: 2, unknown: 3 };
    return (order[a.status] ?? 3) - (order[b.status] ?? 3);
  });

  return (
    <div className="overflow-y-auto flex-1 pr-1 space-y-2">
      <div className="text-[11px] text-ink-muted">
        {interNodeLinks.length} link{interNodeLinks.length !== 1 ? 's' : ''} between{' '}
        {results.length} sites
      </div>

      {sortedLinks.map((link, i) => (
        <div
          key={i}
          className={[
            'p-2.5 rounded-[8px] bg-surface/60 border border-border border-l-2 space-y-2',
            BORDER_ACCENT[link.status] || BORDER_ACCENT.unknown,
          ].join(' ')}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-ink truncate">
              {link.node_a_name} → {link.node_b_name}
            </span>
            <Badge tone={STATUS_TONE[link.status] || 'neutral'}>
              {STATUS_LABELS[link.status] || link.status}
            </Badge>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                Distance
              </div>
              <div className="font-mono text-ink-secondary tabular-nums">
                {units === 'imperial'
                  ? `${(link.dist_km * 0.621371).toFixed(2)} mi`
                  : `${link.dist_km.toFixed(2)} km`}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                Path Loss
              </div>
              <div className="font-mono text-ink-secondary tabular-nums">
                {link.path_loss_db} dB
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                Fresnel
              </div>
              <div
                className={[
                  'font-mono font-semibold tabular-nums',
                  link.min_clearance_ratio >= 0.6
                    ? 'text-good'
                    : link.min_clearance_ratio >= 0
                      ? 'text-warn'
                      : 'text-bad',
                ].join(' ')}
              >
                {link.min_clearance_ratio > 50
                  ? 'Clear'
                  : `${(link.min_clearance_ratio * 100).toFixed(0)}%`}
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default LinksTab;
