import React, { useEffect } from 'react';
import PropTypes from 'prop-types';
import { Info, X } from 'lucide-react';
import { Button } from '../../ui';

const ModelComparisonTable = ({ onClose }) => {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-label="Propagation Model Guide"
      style={{ animation: 'meshrf-fade 0.15s ease-out' }}
      className="absolute inset-0 z-[20] rounded-[10px] bg-panel-solid/98 backdrop-blur-md p-4 flex flex-col text-ink"
    >
      <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-border shrink-0">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Info size={15} className="text-accent" />
          <span>Propagation Model Guide</span>
        </div>
        <Button
          variant="ghost"
          size="iconSm"
          onClick={onClose}
          aria-label="Close model guide"
        >
          <X size={14} />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto space-y-3 text-xs text-ink-secondary pr-1">
        <p className="m-0 text-ink-muted leading-relaxed">
          Select the propagation engine that matches your terrain and planning stage:
        </p>

        <div className="space-y-2">
          <div className="p-2.5 rounded-[8px] bg-surface border border-border">
            <div className="font-semibold text-accent">Longley-Rice ITM (WASM)</div>
            <p className="m-0 mt-0.5 text-[11px] leading-relaxed">
              Full NTIA Irregular Terrain Model running in-browser. Models terrain diffraction,
              troposcatter, ground conductivity, and statistical variability. Best general-purpose accuracy.
            </p>
          </div>
          <div className="p-2.5 rounded-[8px] bg-surface border border-border">
            <div className="font-semibold text-good">Bullington</div>
            <p className="m-0 mt-0.5 text-[11px] leading-relaxed">
              Terrain-aware knife-edge diffraction over elevation profiles. Fast sanity check for rural ridges.
            </p>
          </div>
          <div className="p-2.5 rounded-[8px] bg-surface border border-border">
            <div className="font-semibold text-ink">Okumura-Hata / COST 231</div>
            <p className="m-0 mt-0.5 text-[11px] leading-relaxed">
              Empirical urban/suburban clutter model (150–2000 MHz, 1–20 km). Assumes flat ground; ignores hilltop clearance.
            </p>
          </div>
          <div className="p-2.5 rounded-[8px] bg-surface border border-border">
            <div className="font-semibold text-ink-secondary">Free Space (FSPL)</div>
            <p className="m-0 mt-0.5 text-[11px] leading-relaxed">
              Idealized unobstructed path loss (ITU-R P.525-4). Useful as a theoretical upper bound.
            </p>
          </div>
        </div>
      </div>

      <div className="pt-3 mt-3 border-t border-border shrink-0">
        <Button variant="primary" size="sm" onClick={onClose} className="w-full">
          Done
        </Button>
      </div>
    </div>
  );
};

ModelComparisonTable.propTypes = {
  onClose: PropTypes.func.isRequired,
};

export default ModelComparisonTable;
