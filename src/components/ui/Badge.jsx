import React from 'react';

const TONES = {
  neutral: 'bg-surface text-ink-secondary border-border',
  accent: 'bg-accent-soft text-accent border-accent/35',
  good: 'bg-good-soft text-good border-good/40',
  warn: 'bg-warn-soft text-warn border-warn/40',
  bad: 'bg-bad-soft text-bad border-bad/40',
};

export function Badge({ tone = 'neutral', className = '', children, ...rest }) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold tracking-wide uppercase tabular-nums whitespace-nowrap',
        TONES[tone] || TONES.neutral,
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </span>
  );
}

export default Badge;
