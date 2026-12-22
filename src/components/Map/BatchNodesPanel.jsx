import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import { ChevronDown, ChevronUp, Info, Trash2, X } from 'lucide-react';
import { useUI } from '../../context/UIContext';
import BatchNodesList from './UI/BatchNodesList';
import { Button } from '../ui';

const BatchNodesPanel = ({
  nodes,
  selectedNodes = [],
  onCenter,
  onClear,
  onNodeSelect,
  forceMinimized = false,
}) => {
  const { isMobile, sidebarIsOpen } = useUI();
  const [isMinimized, setIsMinimized] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const panelRef = useRef(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (forceMinimized) setIsMinimized(true);
  }, [forceMinimized]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    L.DomEvent.disableClickPropagation(panel);
    L.DomEvent.disableScrollPropagation(panel);
  }, []);

  const leftOffsetClass = !isMobile && sidebarIsOpen ? 'left-[324px]' : 'left-3';

  if (isMinimized) {
    return (
      <div
        ref={panelRef}
        data-batch-panel="true"
        onWheel={(e) => e.stopPropagation()}
        style={{
          bottom: isMobile ? 'auto' : 'calc(var(--safe-area-bottom) + 52px)',
          top: isMobile ? 'calc(var(--safe-area-top) + 104px)' : 'auto',
        }}
        className={['fixed z-[550] transition-[left] duration-200', leftOffsetClass].join(' ')}
      >
        <button
          type="button"
          onClick={() => setIsMinimized(false)}
          className="h-8 px-3 rounded-[8px] bg-panel backdrop-blur-md border border-border shadow-island text-xs font-semibold text-ink hover:border-border-strong inline-flex items-center gap-2 cursor-pointer"
        >
          <span className="text-accent">Batch Sites ({nodes.length})</span>
          <ChevronUp size={13} className="text-ink-muted" />
        </button>
      </div>
    );
  }

  return (
    <div
      ref={panelRef}
      data-batch-panel="true"
      onWheel={(e) => e.stopPropagation()}
      style={{
        bottom: isMobile ? 'auto' : 'calc(var(--safe-area-bottom) + 52px)',
        top: isMobile ? 'calc(var(--safe-area-top) + 104px)' : 'auto',
      }}
      className={[
        'fixed z-[550] flex flex-col rounded-[10px] bg-panel backdrop-blur-md border border-border shadow-island p-3.5 text-ink transition-[left] duration-200',
        leftOffsetClass,
        isMobile ? 'w-[min(calc(100vw-64px),300px)] max-h-[38dvh]' : 'w-[300px] max-h-[420px]',
      ].join(' ')}
    >
      {showHelp && (
        <div
          style={{ animation: 'meshrf-fade 0.15s ease-out' }}
          className="absolute inset-0 z-20 rounded-[10px] bg-panel-solid/98 backdrop-blur-md p-4 flex flex-col"
        >
          <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-border">
            <span className="text-xs font-semibold text-ink">Batch Sites Guide</span>
            <Button
              variant="ghost"
              size="iconSm"
              onClick={() => setShowHelp(false)}
              aria-label="Close help"
            >
              <X size={13} />
            </Button>
          </div>
          <ul className="list-disc pl-4 space-y-1.5 text-xs text-ink-secondary flex-1 m-0">
            <li>Click any site card to assign it for Link Analysis.</li>
            <li>First click sets TX (Green); second sets RX (Red).</li>
            <li>Clicking a card also centers the map on that site.</li>
          </ul>
          <Button variant="primary" size="xs" onClick={() => setShowHelp(false)} className="w-full mt-3">
            Done
          </Button>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 mb-2.5 shrink-0">
        <h3 className="m-0 text-xs font-semibold text-ink">
          Batch Sites <span className="text-ink-muted font-mono">({nodes.length})</span>
        </h3>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="iconSm"
            onClick={() => setShowHelp(true)}
            title="Batch sites help"
            aria-label="Batch sites help"
          >
            <Info size={13} />
          </Button>
          <Button
            variant="ghost"
            size="iconSm"
            onClick={() => setIsMinimized(true)}
            title="Minimize"
            aria-label="Minimize batch sites panel"
          >
            <ChevronDown size={14} />
          </Button>
        </div>
      </div>

      <BatchNodesList
        nodes={nodes}
        selectedNodes={selectedNodes}
        onNodeSelect={onNodeSelect}
        onCenter={onCenter}
      />

      <Button
        variant="danger"
        size="xs"
        className="w-full shrink-0"
        onClick={(e) => {
          e.stopPropagation();
          onClear();
        }}
      >
        <Trash2 size={12} />
        Clear All Sites
      </Button>
    </div>
  );
};

export default BatchNodesPanel;
