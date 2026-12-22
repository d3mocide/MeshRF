import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import SiteSelectionSettings from './SiteSelectionSettings.jsx';
import NodeManager from './NodeManager.jsx';
import { useRF } from '../../../context/RFContext';
import { Button, SegmentedControl } from '../../ui';

const SiteAnalysisPanel = ({
  active,
  weights,
  setWeights,
  mode,
  setMode,
  selectedLocation,
  isResultsVisible,
}) => {
  const { isMobile } = useRF();
  const [isMinimized, setIsMinimized] = useState(false);

  if (!active || isResultsVisible) return null;

  return (
    <div
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onScroll={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      style={{
        paddingBottom: isMobile ? 'calc(16px + var(--safe-area-bottom))' : '16px',
        animation: 'meshrf-fade 0.15s ease-out',
      }}
      className={[
        'fixed z-[600] flex flex-col bg-panel backdrop-blur-md border border-border shadow-island text-ink overflow-hidden',
        isMobile
          ? 'bottom-0 left-0 right-0 max-h-[78dvh] rounded-t-[16px] border-x-0 border-b-0'
          : 'top-3 right-3 w-[380px] max-h-[calc(100dvh-24px)] rounded-[10px]',
      ].join(' ')}
    >
      {/* Mobile Drag Handle */}
      {isMobile && (
        <button
          type="button"
          onClick={() => setIsMinimized((prev) => !prev)}
          aria-label={isMinimized ? 'Expand site analysis' : 'Minimize site analysis'}
          className="w-full pt-2.5 pb-0.5 flex justify-center cursor-pointer shrink-0"
        >
          <span className="w-9 h-1 rounded-full bg-border-strong" />
        </button>
      )}

      {/* Header + Mode Tabs */}
      <div
        className={[
          'px-4 space-y-2.5 shrink-0',
          isMobile ? 'pt-2' : 'pt-3.5',
          !isMobile || !isMinimized ? 'pb-3 border-b border-border' : 'pb-1',
        ].join(' ')}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="m-0 text-sm font-semibold text-ink tracking-tight">Site Analysis</h3>
            {isMobile && isMinimized && (
              <span className="text-[11px] text-ink-muted font-medium">
                · {mode === 'auto' ? 'Coverage Scan' : 'Multi-Site'}
              </span>
            )}
          </div>
          {isMobile && (
            <Button
              variant="ghost"
              size="iconSm"
              onClick={() => setIsMinimized((prev) => !prev)}
              aria-label={isMinimized ? 'Expand site analysis' : 'Minimize site analysis'}
            >
              {isMinimized ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </Button>
          )}
        </div>
        {(!isMobile || !isMinimized) && (
          <SegmentedControl
            value={mode}
            onChange={setMode}
            ariaLabel="Site analysis mode"
            options={[
              { value: 'auto', label: 'Coverage Scan' },
              { value: 'manual', label: 'Multi-Site' },
            ]}
          />
        )}
      </div>

      {/* Content */}
      {(!isMobile || !isMinimized) && (
        <div className="p-4 overflow-y-auto flex-1 min-h-0">
          {mode === 'auto' ? (
            <SiteSelectionSettings weights={weights} setWeights={setWeights} active={true} />
          ) : (
            <NodeManager selectedLocation={selectedLocation} />
          )}
        </div>
      )}
    </div>
  );
};

export default SiteAnalysisPanel;
