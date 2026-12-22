import React from 'react';
import PropTypes from 'prop-types';
import { AlertTriangle } from 'lucide-react';

const TONE_TEXT = {
  good: 'text-good',
  warn: 'text-warn',
  bad: 'text-bad',
  accent: 'text-accent',
  neutral: 'text-ink',
};

const LinkBudgetDisplay = ({
  distDisplay,
  margin,
  statusTone,
  budget,
  clearanceDisplay,
  diffractionLoss,
}) => {
  const marginFormatted =
    typeof margin === 'number' && Number.isFinite(margin)
      ? `${margin >= 0 ? '+' : ''}${margin} dB`
      : '--';

  return (
    <div className="grid grid-cols-2 gap-2 mb-3 shrink-0">
      <div className="p-2.5 rounded-[8px] bg-surface border border-border">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
          Distance
        </div>
        <div className="text-sm font-mono font-semibold text-ink tabular-nums mt-0.5 select-text">
          {distDisplay}
        </div>
      </div>

      <div className="p-2.5 rounded-[8px] bg-surface border border-border">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
          Link Margin
        </div>
        <div
          className={[
            'text-sm font-mono font-semibold tabular-nums mt-0.5 select-text',
            TONE_TEXT[statusTone] || 'text-ink',
          ].join(' ')}
        >
          {marginFormatted}
        </div>
      </div>

      <div className="p-2.5 rounded-[8px] bg-surface border border-border">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
          RSSI
        </div>
        <div className="text-sm font-mono font-semibold text-accent tabular-nums mt-0.5 select-text">
          {budget ? `${budget.rssi} dBm` : '--'}
        </div>
      </div>

      <div className="p-2.5 rounded-[8px] bg-surface border border-border">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
          1st Fresnel
        </div>
        <div className="text-sm font-mono font-semibold text-ink tabular-nums mt-0.5 select-text">
          {clearanceDisplay}
        </div>
      </div>

      {diffractionLoss > 0 && (
        <div className="col-span-2 flex items-center justify-between px-2.5 py-2 rounded-[8px] bg-bad-soft border border-bad/35">
          <div className="flex items-center gap-1.5 text-xs font-medium text-bad">
            <AlertTriangle size={13} />
            <span>Diffraction Loss</span>
          </div>
          <div className="text-xs font-mono font-bold text-bad tabular-nums select-text">
            −{diffractionLoss} dB
          </div>
        </div>
      )}
    </div>
  );
};

LinkBudgetDisplay.propTypes = {
  distDisplay: PropTypes.string.isRequired,
  margin: PropTypes.number.isRequired,
  statusTone: PropTypes.oneOf(['good', 'warn', 'bad', 'neutral', 'accent']).isRequired,
  budget: PropTypes.object,
  clearanceDisplay: PropTypes.string.isRequired,
  diffractionLoss: PropTypes.number.isRequired,
};

export default LinkBudgetDisplay;
