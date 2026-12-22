import React from 'react';

export function SegmentedControl({ options, value, onChange, size = 'sm', className = '', ariaLabel }) {
  const padClass = size === 'xs' ? 'py-1 px-2 text-[11px]' : 'py-1.5 px-2.5 text-xs';

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={[
        'grid p-0.5 bg-surface border border-border rounded-[8px] gap-0.5 select-none',
        className,
      ].join(' ')}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const isActive = opt.value === value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(opt.value)}
            className={[
              'inline-flex items-center justify-center gap-1.5 font-semibold rounded-[6px] transition-all cursor-pointer truncate',
              padClass,
              isActive
                ? 'bg-panel-solid text-ink shadow-sm ring-1 ring-border'
                : 'text-ink-muted hover:text-ink',
            ].join(' ')}
          >
            {Icon && <Icon size={13} className="shrink-0" />}
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export default SegmentedControl;
