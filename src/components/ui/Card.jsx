export function Card({ children, featured = false, className = '', ...props }) {
  return (
    <div
      className={`min-w-0 max-w-full rounded-2xl border transition-all duration-150 ${
        featured
          ? 'border-primary bg-primary-subtle/25 shadow-[var(--shadow-sm)] ring-1 ring-primary/20'
          : 'border-border bg-surface-elevated shadow-[var(--shadow-sm)]'
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '' }) {
  return <div className={`min-w-0 border-b border-border px-4 py-4 sm:px-5 ${className}`}>{children}</div>;
}

export function CardTitle({ children, className = '' }) {
  return (
    <h3 className={`min-w-0 break-words text-base font-semibold tracking-tight text-foreground ${className}`}>
      {children}
    </h3>
  );
}

export function CardContent({ children, className = '' }) {
  return <div className={`min-w-0 p-4 sm:p-5 ${className}`}>{children}</div>;
}
