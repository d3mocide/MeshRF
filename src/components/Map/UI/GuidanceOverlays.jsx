import React from 'react';
import { HelpCircle, ChevronUp } from 'lucide-react';
import { HELP_CONTENT } from '../../../data/helpContent';
import { useUI } from '../../../context/UIContext';

const GuidanceOverlays = ({
  toolMode,
  nodes,
  optimizeState,
  isMobile,
  viewshedObserver,
  rfObserver,
  siteAnalysisMode,
  linkHelp,
  setLinkHelp,
  elevationHelp,
  setElevationHelp,
  viewshedHelp,
  setViewshedHelp,
  rfHelp,
  setRFHelp,
  isResultsVisible,
}) => {
  const { sidebarIsOpen } = useUI();

  if (isResultsVisible) return null;

  let activeGuide = null;
  if (toolMode === 'link' && nodes.length < 2) {
    const needsNodeA = nodes.length === 0 || nodes[0]?.slot === 'B';
    activeGuide = {
      key: 'link',
      isOpen: linkHelp,
      toggle: setLinkHelp,
      dotClass: needsNodeA ? 'bg-good' : 'bg-bad',
      prompt: needsNodeA
        ? 'Click the map to place Transmitter (Node A)'
        : 'Click the map to place Receiver (Node B)',
    };
  } else if (
    toolMode === 'optimize' &&
    siteAnalysisMode === 'auto' &&
    !optimizeState.loading &&
    (optimizeState.ghostNodes?.length ?? 0) === 0
  ) {
    activeGuide = {
      key: 'coverage',
      isOpen: elevationHelp,
      toggle: setElevationHelp,
      dotClass: 'bg-accent',
      prompt: optimizeState.center
        ? 'Move cursor to size radius, then click to scan'
        : 'Click the map to place your Transmitter center',
    };
  } else if (toolMode === 'optimize' && siteAnalysisMode === 'manual') {
    activeGuide = {
      key: 'multiSite',
      isOpen: elevationHelp,
      toggle: setElevationHelp,
      dotClass: 'bg-accent',
      prompt: 'Click map locations or import CSV to compare candidate sites',
    };
  } else if (toolMode === 'viewshed' && !viewshedObserver) {
    activeGuide = {
      key: 'viewshed',
      isOpen: viewshedHelp,
      toggle: setViewshedHelp,
      dotClass: 'bg-[#a855f7]',
      prompt: 'Click the map to place Viewshed observer',
    };
  } else if (toolMode === 'rf_coverage' && !rfObserver) {
    activeGuide = {
      key: 'rfSimulator',
      isOpen: rfHelp,
      toggle: setRFHelp,
      dotClass: 'bg-[#f97316]',
      prompt: 'Click the map to run RF propagation simulation',
    };
  }

  if (!activeGuide) return null;

  const content = HELP_CONTENT[activeGuide.key];
  if (!content) return null;

  // On mobile, tools that mount a bottom sheet before placement (Sites, Viewshed, RF Sim)
  // would cover a bottom-anchored pill, so dock the guidance pill just below the top toolbar
  // and clear of LocateControl on the right.
  const dockTopOnMobile =
    isMobile && (toolMode === 'optimize' || toolMode === 'viewshed' || toolMode === 'rf_coverage');

  // Center relative to the visible map area on desktop
  const centerLeftStyle =
    !isMobile && sidebarIsOpen ? 'calc(50% + 156px)' : '50%';

  return (
    <div
      style={
        dockTopOnMobile
          ? {
              left: '12px',
              right: '52px',
              top: 'calc(var(--safe-area-top) + 104px)',
              animation: 'meshrf-fade 0.18s ease-out',
            }
          : {
              left: centerLeftStyle,
              bottom: 'calc(var(--safe-area-bottom) + 56px)',
              animation: 'meshrf-slide-up 0.2s ease-out',
            }
      }
      className={[
        'fixed z-[500] pointer-events-auto',
        dockTopOnMobile ? '' : '-translate-x-1/2 max-w-[min(92vw,440px)] w-max',
      ].join(' ')}
    >
      <div className="rounded-[10px] bg-panel backdrop-blur-md border border-border shadow-island px-3.5 py-2 text-ink">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className={['w-2 h-2 rounded-full shrink-0', activeGuide.dotClass].join(' ')} />
            <span className="text-xs font-medium text-ink truncate">
              {activeGuide.prompt}
            </span>
          </div>

          <button
            type="button"
            onClick={() => activeGuide.toggle(!activeGuide.isOpen)}
            aria-expanded={activeGuide.isOpen}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[6px] bg-surface border border-border text-[11px] font-semibold text-ink-secondary hover:text-ink hover:border-border-strong transition-colors cursor-pointer shrink-0"
          >
            {activeGuide.isOpen ? (
              <>
                <ChevronUp size={12} />
                <span>Hide</span>
              </>
            ) : (
              <>
                <HelpCircle size={12} />
                <span>Guide</span>
              </>
            )}
          </button>
        </div>

        {activeGuide.isOpen && (
          <div className="mt-2.5 pt-2.5 border-t border-border text-xs text-ink-secondary space-y-2 max-w-[380px] whitespace-normal">
            <div>
              <div className="font-semibold text-ink">{content.title}</div>
              <p className="text-ink-muted mt-0.5 m-0">{content.summary}</p>
            </div>
            <ul className="list-disc pl-4 space-y-1 m-0 text-[11px]">
              {content.steps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
              {content.extra && (
                <li className="text-accent font-medium">{content.extra}</li>
              )}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

export default GuidanceOverlays;
