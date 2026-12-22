import React from 'react';
import { ChevronDown } from 'lucide-react';

export function FieldLabel({ htmlFor, label, value, hint, className = '' }) {
  return (
    <div className={['flex items-baseline justify-between gap-2 mb-1', className].join(' ')}>
      <label
        htmlFor={htmlFor}
        className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted select-none"
      >
        {label}
      </label>
      {(value !== undefined || hint) && (
        <span className="text-xs font-mono font-medium text-ink tabular-nums">
          {value}
          {hint && <span className="text-ink-muted font-sans font-normal ml-1">{hint}</span>}
        </span>
      )}
    </div>
  );
}

export function Select({ id, name, value, onChange, disabled = false, className = '', children, ...rest }) {
  return (
    <div className={['relative', className].join(' ')}>
      <select
        id={id}
        name={name || id}
        value={value}
        onChange={onChange}
        disabled={disabled}
        className={[
          'w-full h-8 pl-2.5 pr-8 rounded-[8px] text-xs font-medium text-ink bg-surface border border-border',
          'appearance-none cursor-pointer transition-colors',
          'hover:border-border-strong focus:border-accent',
          'disabled:opacity-50 disabled:cursor-not-allowed',
        ].join(' ')}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown
        size={14}
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted"
      />
    </div>
  );
}

export function Input({ id, name, className = '', ...rest }) {
  return (
    <input
      id={id}
      name={name || id}
      className={[
        'w-full h-8 px-2.5 rounded-[8px] text-xs font-mono text-ink bg-surface border border-border tabular-nums',
        'placeholder:text-ink-muted placeholder:font-sans transition-colors',
        'hover:border-border-strong focus:border-accent',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        className,
      ].join(' ')}
      {...rest}
    />
  );
}

export function Slider({
  id,
  name,
  min,
  max,
  step = 1,
  value,
  onChange,
  onMouseUp,
  onTouchEnd,
  color,
  disabled = false,
  ariaLabel,
  className = '',
}) {
  const numMin = Number(min);
  const numMax = Number(max);
  const numVal = Number(value);
  const pct = numMax > numMin ? Math.max(0, Math.min(100, ((numVal - numMin) / (numMax - numMin)) * 100)) : 0;

  return (
    <input
      id={id}
      name={name || id}
      aria-label={ariaLabel}
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={onChange}
      onMouseUp={onMouseUp}
      onTouchEnd={onTouchEnd}
      style={{
        '--range-progress': `${pct}%`,
        ...(color ? { '--range-color': color } : {}),
      }}
      className={['block w-full disabled:opacity-50', className].join(' ')}
    />
  );
}
