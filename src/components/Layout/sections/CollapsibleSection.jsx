import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

const CollapsibleSection = ({
  title,
  isOpen,
  onToggle,
  children,
  badge = null,
  alwaysVisible = null,
  collapsible = true,
}) => (
  <section className="space-y-2.5">
    {collapsible ? (
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="w-full flex items-center justify-between text-left group cursor-pointer"
      >
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold text-ink tracking-tight">{title}</span>
          {badge && (
            <span className="text-[10px] font-mono text-ink-muted px-1.5 py-0.5 rounded bg-surface border border-border">
              {badge}
            </span>
          )}
        </div>
        <span className="text-ink-muted group-hover:text-ink transition-colors">
          {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </span>
      </button>
    ) : (
      <div className="flex items-center gap-1.5">
        <h3 className="text-xs font-semibold text-ink tracking-tight m-0">{title}</h3>
        {badge && (
          <span className="text-[10px] font-mono text-ink-muted px-1.5 py-0.5 rounded bg-surface border border-border">
            {badge}
          </span>
        )}
      </div>
    )}

    {alwaysVisible && <div>{alwaysVisible}</div>}

    {(isOpen || !collapsible) && (
      <div style={{ animation: 'meshrf-fade 0.15s ease-out' }}>{children}</div>
    )}
  </section>
);

export default CollapsibleSection;
