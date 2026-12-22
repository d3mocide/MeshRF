import React from 'react';
import { Info, X } from 'lucide-react';
import { Button } from '../../../ui';

const OptimizationHelp = ({ showHelp, setShowHelp }) => {
  if (!showHelp) return null;

  return (
    <div
      style={{ animation: 'meshrf-fade 0.15s ease-out' }}
      className="absolute inset-0 z-20 bg-panel-solid/98 backdrop-blur-md p-4 flex flex-col text-ink"
    >
      <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-border">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Info size={15} className="text-accent" />
          <span>Coverage Scan Guide</span>
        </div>
        <Button
          variant="ghost"
          size="iconSm"
          onClick={() => setShowHelp(false)}
          aria-label="Close help"
        >
          <X size={14} />
        </Button>
      </div>
      <div className="text-xs text-ink-secondary space-y-2.5 flex-1 overflow-y-auto">
        <p className="m-0 leading-relaxed">
          Identifies optimal reception spots that maximize Line-of-Sight, Fresnel clearance,
          and terrain prominence relative to your transmitter.
        </p>
        <ul className="list-disc pl-4 space-y-1.5 m-0">
          <li><strong>Click a candidate row</strong> to fly the map to that spot.</li>
          <li><strong>Click a numbered marker</strong> on the map to inspect its full terrain profile.</li>
          <li><strong>Adjust weights or radius</strong> and hit Recalculate to refine results.</li>
        </ul>
      </div>
      <Button variant="primary" size="sm" onClick={() => setShowHelp(false)} className="w-full mt-3">
        Done
      </Button>
    </div>
  );
};

export default OptimizationHelp;
