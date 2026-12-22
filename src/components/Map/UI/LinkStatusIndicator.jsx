import React from 'react';
import PropTypes from 'prop-types';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Badge } from '../../ui';

const LinkStatusIndicator = ({
  isMobile,
  isMinimized,
  setIsMinimized,
  statusTone,
  statusText,
  margin,
}) => {
  return (
    <div className="shrink-0">
      {/* Mobile Bottom Sheet Grab Handle */}
      {isMobile && (
        <button
          type="button"
          onClick={() => setIsMinimized(!isMinimized)}
          aria-label={isMinimized ? 'Expand Link Analysis' : 'Minimize Link Analysis'}
          className="w-full flex flex-col items-center gap-2 pb-2 pt-0.5 cursor-pointer"
        >
          <div className="w-9 h-1 rounded-full bg-border-strong/50" />
          {isMinimized && (
            <div className="flex items-center gap-2.5">
              <Badge tone={statusTone}>{statusText}</Badge>
              <span className="text-xs font-mono font-semibold text-ink tabular-nums">
                {margin >= 0 ? `+${margin}` : margin} dB margin
              </span>
            </div>
          )}
        </button>
      )}

      {/* Header Row */}
      {(!isMinimized || !isMobile) && (
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="m-0 text-sm font-semibold text-ink tracking-tight truncate">
              Link Analysis
            </h3>
            {isMobile && (
              <button
                type="button"
                onClick={() => setIsMinimized(!isMinimized)}
                aria-label="Toggle panel"
                className="text-ink-muted hover:text-ink p-0.5 cursor-pointer"
              >
                {isMinimized ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>
            )}
          </div>
          <Badge tone={statusTone}>{statusText}</Badge>
        </div>
      )}
    </div>
  );
};

LinkStatusIndicator.propTypes = {
  isMobile: PropTypes.bool.isRequired,
  isMinimized: PropTypes.bool.isRequired,
  setIsMinimized: PropTypes.func.isRequired,
  statusTone: PropTypes.oneOf(['good', 'warn', 'bad', 'neutral', 'accent']).isRequired,
  statusText: PropTypes.string.isRequired,
  margin: PropTypes.number.isRequired,
};

export default LinkStatusIndicator;
