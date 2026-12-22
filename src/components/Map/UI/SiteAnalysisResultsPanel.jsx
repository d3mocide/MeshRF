import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Info, X, Play, Trash2 } from 'lucide-react';
import { useUI } from '../../../context/UIContext';
import SitesTab from './SiteAnalysis/SitesTab';
import LinksTab from './SiteAnalysis/LinksTab';
import TopologyTab from './SiteAnalysis/TopologyTab';
import { Button, SegmentedControl } from '../../ui';

const HELP_ITEMS = {
  Sites: [
    { term: 'Elevation', def: 'Ground elevation at this location. Higher sites generally improve LOS coverage.' },
    { term: 'Coverage Area', def: 'Total terrain area visible from this site within the scan radius.' },
    { term: 'Unique Coverage', def: 'Percentage of this node’s coverage area not covered by any other selected site. Low % indicates redundancy.' },
    { term: 'Links', def: 'Number of other selected sites this node has a viable or degraded RF link to.' },
  ],
  Links: [
    { term: 'Viable', def: 'Fresnel zone ≥60% clear. Full link budget margin expected.' },
    { term: 'Degraded', def: 'Fresnel zone 0–60% clear. Link may work with reduced margin.' },
    { term: 'Blocked', def: 'Terrain obstructs direct LOS path. Relay likely required.' },
    { term: 'Path Loss', def: 'Estimated Bullington diffraction + free-space path loss (dB).' },
    { term: 'Fresnel', def: 'Fresnel clearance ratio at the most obstructed point (≥60% target).' },
  ],
  Topology: [
    { term: 'Mesh Score', def: 'Percentage of node pairs reachable directly or via relay. 100% = fully connected mesh.' },
    { term: 'Multi-hop relay', def: 'Paths with ≥2 hops route traffic through an intermediate site.' },
  ],
};

const SiteAnalysisResultsPanel = ({
  results,
  interNodeLinks,
  totalUniqueCoverageKm2,
  onCenter,
  onClear,
  onRunNew,
  units,
}) => {
  const { isMobile } = useUI();
  const [isMinimized, setIsMinimized] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [activeTab, setActiveTab] = useState('Sites');

  const combinedArea =
    totalUniqueCoverageKm2 != null
      ? units === 'imperial'
        ? `${(totalUniqueCoverageKm2 * 0.386102).toFixed(2)} mi²`
        : `${totalUniqueCoverageKm2.toFixed(2)} km²`
      : null;

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      style={{
        maxHeight: isMinimized ? '64px' : isMobile ? '84dvh' : 'calc(100dvh - 24px)',
        paddingBottom: isMobile ? 'calc(16px + var(--safe-area-bottom))' : '16px',
      }}
      className={[
        'fixed z-[600] flex flex-col bg-panel backdrop-blur-md border border-border shadow-island text-ink p-4 overflow-hidden transition-all duration-200',
        isMobile
          ? 'bottom-0 left-0 right-0 rounded-t-[16px] border-x-0 border-b-0'
          : 'top-3 right-3 w-[380px] rounded-[10px]',
      ].join(' ')}
    >
      {/* Help Overlay */}
      {showHelp && (
        <div
          style={{ animation: 'meshrf-fade 0.15s ease-out' }}
          className="absolute inset-0 z-20 bg-panel-solid/98 backdrop-blur-md p-4 flex flex-col"
        >
          <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-border">
            <span className="text-sm font-semibold text-ink">{activeTab} — Field Guide</span>
            <Button
              variant="ghost"
              size="iconSm"
              onClick={() => setShowHelp(false)}
              aria-label="Close help"
            >
              <X size={14} />
            </Button>
          </div>
          <div className="overflow-y-auto flex-1 space-y-2.5 pr-1">
            {(HELP_ITEMS[activeTab] || []).map(({ term, def }) => (
              <div key={term} className="p-2.5 rounded-[8px] bg-surface border border-border">
                <div className="text-xs font-semibold text-accent">{term}</div>
                <div className="text-xs text-ink-secondary mt-0.5 leading-relaxed">{def}</div>
              </div>
            ))}
          </div>
          <Button variant="primary" size="sm" onClick={() => setShowHelp(false)} className="w-full mt-3">
            Done
          </Button>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
        <div className="min-w-0">
          <h3 className="m-0 text-sm font-semibold text-ink tracking-tight">
            Site Analysis Results
          </h3>
          <div className="text-[11px] text-ink-muted font-mono tabular-nums mt-0.5">
            {results.length} site{results.length !== 1 ? 's' : ''}
            {combinedArea && <span> · {combinedArea} combined</span>}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="iconSm"
            onClick={() => setShowHelp(true)}
            title="Field guide"
            aria-label="Field guide"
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
          <div className="mb-3 shrink-0">
            <SegmentedControl
              value={activeTab}
              onChange={setActiveTab}
              ariaLabel="Site results tabs"
              options={[
                { value: 'Sites', label: 'Sites' },
                { value: 'Links', label: 'Links' },
                { value: 'Topology', label: 'Topology' },
              ]}
            />
          </div>

          <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
            {activeTab === 'Sites' && (
              <SitesTab results={results} units={units} onCenter={onCenter} />
            )}
            {activeTab === 'Links' && (
              <LinksTab results={results} interNodeLinks={interNodeLinks} units={units} />
            )}
            {activeTab === 'Topology' && (
              <TopologyTab results={results} interNodeLinks={interNodeLinks} />
            )}
          </div>

          <div className="mt-3 pt-3 border-t border-border flex items-center gap-2 shrink-0">
            <Button variant="subtle" size="sm" onClick={onRunNew} className="flex-1">
              <Play size={13} />
              New Analysis
            </Button>
            <Button variant="danger" size="sm" onClick={onClear}>
              <Trash2 size={13} />
              Clear
            </Button>
          </div>
        </>
      )}
    </div>
  );
};

export default SiteAnalysisResultsPanel;
