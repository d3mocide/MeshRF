import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import { ChevronDown, ChevronUp, Info, Download, RefreshCw, Trash2 } from 'lucide-react';
import { useUI } from '../../context/UIContext';
import OptimizationHelp from './UI/Optimization/OptimizationHelp';
import ScoringWeights from './UI/Optimization/ScoringWeights';
import ResultRow from './UI/Optimization/ResultRow';
import { Button } from '../ui';

const OptimizationResultsPanel = ({
  results,
  weights,
  onCenter,
  onReset,
  onRecalculate,
}) => {
  const { isMobile } = useUI();
  const [isMinimized, setIsMinimized] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const panelRef = useRef(null);

  useEffect(() => {
    if (panelRef.current) {
      L.DomEvent.disableScrollPropagation(panelRef.current);
      L.DomEvent.disableClickPropagation(panelRef.current);
    }
  }, []);

  return (
    <div
      ref={panelRef}
      style={{
        maxHeight: isMinimized ? '64px' : isMobile ? '84dvh' : 'calc(100dvh - 24px)',
        paddingBottom: isMobile ? 'calc(16px + var(--safe-area-bottom))' : '16px',
      }}
      className={[
        'fixed z-[600] flex flex-col bg-panel backdrop-blur-md border border-border shadow-island text-ink p-4 overflow-hidden transition-all duration-200',
        isMobile
          ? 'bottom-0 left-0 right-0 rounded-t-[16px] border-x-0 border-b-0'
          : 'top-3 right-3 w-[360px] rounded-[10px]',
      ].join(' ')}
    >
      <OptimizationHelp showHelp={showHelp} setShowHelp={setShowHelp} results={results} />

      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
        <div>
          <h3 className="m-0 text-sm font-semibold text-ink tracking-tight">
            Top {results.length} Best Links
          </h3>
          <div className="text-[11px] text-ink-muted">Click a candidate to center map</div>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="iconSm"
            onClick={() => setShowHelp(true)}
            title="Coverage scan guide"
            aria-label="Coverage scan guide"
          >
            <Info size={14} />
          </Button>
          <Button
            variant="ghost"
            size="iconSm"
            onClick={() => setIsMinimized(!isMinimized)}
            title={isMinimized ? 'Expand' : 'Minimize'}
            aria-label={isMinimized ? 'Expand results' : 'Minimize results'}
          >
            {isMinimized ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </Button>
        </div>
      </div>

      {!isMinimized && (
        <>
          <ScoringWeights weights={weights} isMinimized={isMinimized} />

          <div className="overflow-y-auto flex-1 pr-1 min-h-0">
            {results.map((node, index) => (
              <ResultRow key={index} node={node} index={index} onCenter={onCenter} />
            ))}
          </div>

          <div className="mt-3 pt-3 border-t border-border space-y-2 shrink-0">
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                size="xs"
                onClick={() => {
                  import('../../utils/rfService').then(({ exportResults }) => {
                    exportResults(results, 'csv');
                  });
                }}
              >
                <Download size={12} />
                Export CSV
              </Button>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => {
                  import('../../utils/rfService').then(({ exportResults }) => {
                    exportResults(results, 'kml');
                  });
                }}
              >
                <Download size={12} />
                Export KML
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Button variant="subtle" size="sm" onClick={onRecalculate} className="flex-1">
                <RefreshCw size={13} />
                Recalculate
              </Button>
              <Button variant="danger" size="sm" onClick={onReset}>
                <Trash2 size={13} />
                Clear
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default OptimizationResultsPanel;
