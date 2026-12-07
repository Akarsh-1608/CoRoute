'use client';

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  type = 'button',
  ...props
}) {
  const variants = {
    primary:
      'bg-primary text-primary-foreground hover:bg-primary-hover border border-transparent shadow-xs disabled:opacity-50',
    lime:
      'bg-lime text-lime-foreground hover:opacity-90 border border-lime-border font-semibold shadow-xs disabled:opacity-50',
    secondary:
      'bg-surface-elevated text-foreground border border-border hover:bg-surface-secondary hover:border-border-strong shadow-xs disabled:opacity-50',
    outline:
      'bg-surface-elevated text-foreground border border-border hover:bg-surface-secondary hover:border-border-strong disabled:opacity-50',
    tertiary:
      'bg-transparent text-foreground border border-transparent hover:bg-surface-secondary disabled:opacity-50',
    danger:
      'bg-destructive-surface text-destructive-foreground border border-destructive/30 hover:bg-destructive/15 disabled:opacity-50',
    ghost:
      'bg-transparent text-muted border border-transparent hover:bg-surface-secondary hover:text-foreground disabled:opacity-50',
    emerald:
      'bg-success text-success-foreground border border-transparent hover:opacity-90 shadow-xs disabled:opacity-50',
  };

  const sizes = {
    sm: 'min-h-8 px-3 py-1.5 text-xs rounded-lg',
    md: 'min-h-10 px-4 py-2 text-sm rounded-xl',
    lg: 'min-h-11 px-5 py-2.5 text-sm rounded-xl',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex max-w-full items-center justify-center gap-2 text-center font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 cursor-pointer disabled:cursor-not-allowed ${
        variants[variant] || variants.primary
      } ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {loading && (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
}
