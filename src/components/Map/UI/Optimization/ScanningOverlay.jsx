import React from 'react';
import { Loader2 } from 'lucide-react';

const ScanningOverlay = () => {
  return (
    <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-[750] rounded-[14px] bg-panel backdrop-blur-md border border-border-strong shadow-popover px-6 py-5 text-center flex flex-col items-center gap-2.5 min-w-[260px]">
      <Loader2 size={28} className="text-accent animate-spin" />
      <div className="text-sm font-semibold text-ink tracking-tight">
        Scanning Coverage Area
      </div>
      <div className="text-xs text-ink-muted">
        Evaluating terrain LOS and Fresnel clearance…
      </div>
    </div>
  );
};

export default ScanningOverlay;
