import React, { useEffect } from 'react';
import {
  PanelLeftClose,
  Radio,
  MapPin,
  SlidersHorizontal,
  Sun,
  Moon,
  BookOpen,
  RefreshCw,
} from 'lucide-react';
import BatchProcessing from '../Map/BatchProcessing';
import HardwareSection from './sections/HardwareSection';
import EnvironmentSection from './sections/EnvironmentSection';
import LoRaBandSection from './sections/LoRaBandSection';
import { useUI } from '../../context/UIContext';
import { useHardware } from '../../context/HardwareContext';
import { useRadio } from '../../context/RadioContext';
import { Button, SegmentedControl } from '../ui';
import { version as appVersion } from '../../../package.json';

// Badge shows major.minor ("2.1") from package.json, so it follows releases.
const VERSION_BADGE = appVersion.split('.').slice(0, 2).join('.');

const Sidebar = () => {
  const {
    sidebarIsOpen,
    setSidebarIsOpen,
    sidebarTab,
    setSidebarTab,
    isMobile,
    units,
    setUnits,
    theme,
    toggleTheme,
  } = useUI();

  const { editMode, setEditMode, batchNodes } = useHardware();
  const { triggerRecalc } = useRadio();

  // Auto-close sidebar on mobile mount / breakpoint switch.
  useEffect(() => {
    if (isMobile && sidebarIsOpen) setSidebarIsOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMobile]);

  const tabOptions = [
    { value: 'radio', label: 'Radio', icon: Radio },
    {
      value: 'sites',
      label: batchNodes.length > 0 ? `Sites (${batchNodes.length})` : 'Sites',
      icon: MapPin,
    },
    { value: 'env', label: 'Env', icon: SlidersHorizontal },
  ];

  const scopeOptions = [
    { value: 'GLOBAL', label: 'Global', activeClass: 'bg-accent-soft text-accent border-accent/50' },
    { value: 'A', label: 'Node A · TX', activeClass: 'bg-good-soft text-good border-good/50' },
    { value: 'B', label: 'Node B · RX', activeClass: 'bg-bad-soft text-bad border-bad/50' },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobile && sidebarIsOpen && (
        <div
          aria-hidden="true"
          onClick={() => setSidebarIsOpen(false)}
          className="fixed inset-0 z-[650] bg-black/50 backdrop-blur-[2px] transition-opacity"
        />
      )}

      {/* Floating Detached Island Dock (Cartographic Studio) */}
      <aside
        aria-label="Configuration sidebar"
        className={[
          'fixed z-[700] flex flex-col bg-panel backdrop-blur-md border border-border shadow-island transition-transform duration-200 ease-out overflow-hidden',
          isMobile
            ? 'inset-y-0 left-0 w-[min(86vw,320px)] rounded-r-[14px]'
            : 'top-3 bottom-3 left-3 w-[300px] rounded-[10px]',
          sidebarIsOpen ? 'translate-x-0 pointer-events-auto' : '-translate-x-[calc(100%+24px)] pointer-events-none',
        ].join(' ')}
        style={{
          paddingTop: isMobile ? 'var(--safe-area-top)' : undefined,
          paddingBottom: isMobile ? 'var(--safe-area-bottom)' : undefined,
        }}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <img src="/icon.svg" alt="" className="w-5 h-5" />
            <span className="text-sm font-bold tracking-tight text-ink">meshRF</span>
            <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-full bg-accent-soft text-accent">
              {VERSION_BADGE}
            </span>
          </div>

          <Button
            variant="ghost"
            size="iconSm"
            onClick={() => setSidebarIsOpen(false)}
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose size={15} />
          </Button>
        </div>

        {/* Top-Level Dock Tabs */}
        <div className="px-3 pt-2.5 pb-2 border-b border-border shrink-0">
          <SegmentedControl
            options={tabOptions}
            value={sidebarTab}
            onChange={setSidebarTab}
            ariaLabel="Sidebar sections"
          />
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-4 min-h-0">
          {sidebarTab === 'radio' && (
            <>
              {/* Explicit Node Scope Switcher */}
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1.5">
                  Editing Scope
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {scopeOptions.map((opt) => {
                    const active = editMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setEditMode(opt.value)}
                        className={[
                          'py-1.5 px-1.5 rounded-[7px] border text-[11px] font-semibold transition-colors cursor-pointer truncate',
                          active
                            ? opt.activeClass
                            : 'bg-surface/60 text-ink-muted border-border hover:text-ink hover:border-border-strong',
                        ].join(' ')}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <HardwareSection />
              <div className="border-t border-border pt-3">
                <LoRaBandSection />
              </div>
            </>
          )}

          {sidebarTab === 'sites' && <BatchProcessing />}

          {sidebarTab === 'env' && <EnvironmentSection />}
        </div>

        {/* Recalculate Bar (for Radio & Env tabs) */}
        {(sidebarTab === 'radio' || sidebarTab === 'env') && (
          <div className="px-3.5 py-2.5 border-t border-border bg-surface/40 shrink-0">
            <Button
              variant="subtle"
              size="sm"
              onClick={triggerRecalc}
              className="w-full"
            >
              <RefreshCw size={13} />
              Update Calculation
            </Button>
          </div>
        )}

        {/* Compact Utility Footer: Units + Theme Toggle + Docs */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-border bg-panel-solid/60 shrink-0">
          {/* Units Pill */}
          <div
            role="group"
            aria-label="Measurement units"
            className="inline-flex p-0.5 rounded-[7px] bg-surface border border-border"
          >
            <button
              type="button"
              onClick={() => setUnits('imperial')}
              className={[
                'px-2 py-0.5 text-[11px] font-semibold rounded-[5px] transition-colors cursor-pointer',
                units === 'imperial'
                  ? 'bg-panel-solid text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink',
              ].join(' ')}
            >
              ft / mi
            </button>
            <button
              type="button"
              onClick={() => setUnits('metric')}
              className={[
                'px-2 py-0.5 text-[11px] font-semibold rounded-[5px] transition-colors cursor-pointer',
                units === 'metric'
                  ? 'bg-panel-solid text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink',
              ].join(' ')}
            >
              m / km
            </button>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="iconSm"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            </Button>

            <a
              href="https://github.com/d3mocide/MeshRF/tree/main/Documentation"
              target="_blank"
              rel="noopener noreferrer"
              title="Documentation"
              aria-label="Documentation"
              className="inline-flex items-center gap-1 h-7 px-2 rounded-[6px] text-[11px] font-medium text-ink-muted hover:text-ink hover:bg-surface transition-colors"
            >
              <BookOpen size={13} />
              <span>Docs</span>
            </a>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
