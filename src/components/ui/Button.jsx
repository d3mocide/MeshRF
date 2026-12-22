import React from 'react';

const VARIANTS = {
  primary:
    'bg-accent text-accent-fg border-transparent hover:bg-accent-hover shadow-sm',
  secondary:
    'bg-surface text-ink border-border hover:bg-surface-hover hover:border-border-strong',
  subtle:
    'bg-accent-soft text-accent border-border-strong/50 hover:bg-accent-soft hover:border-accent',
  ghost:
    'bg-transparent text-ink-secondary border-transparent hover:bg-surface hover:text-ink',
  danger:
    'bg-bad-soft text-bad border-bad/30 hover:bg-bad/25 hover:border-bad/50',
  dangerSolid:
    'bg-bad text-white border-transparent hover:opacity-90',
};

const SIZES = {
  xs: 'h-7 px-2 text-xs gap-1 rounded-[6px]',
  sm: 'h-8 px-2.5 text-xs gap-1.5 rounded-[8px]',
  md: 'h-9 px-3.5 text-sm gap-2 rounded-[8px]',
  icon: 'h-8 w-8 p-0 rounded-[8px]',
  iconSm: 'h-7 w-7 p-0 rounded-[6px]',
};

export const Button = React.forwardRef(function Button(
  {
    variant = 'secondary',
    size = 'sm',
    className = '',
    type = 'button',
    disabled = false,
    children,
    ...rest
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled}
      className={[
        'inline-flex items-center justify-center font-medium border transition-colors select-none cursor-pointer',
        'disabled:opacity-45 disabled:cursor-not-allowed',
        VARIANTS[variant] || VARIANTS.secondary,
        SIZES[size] || SIZES.sm,
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </button>
  );
});

export default Button;
