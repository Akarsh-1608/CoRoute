export function Card({ children, featured = false, className = '', ...props }) {
  return (
    <div
      className={`rounded-2xl border transition-all duration-150 ${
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
  return <div className={`border-b border-border px-5 py-4 ${className}`}>{children}</div>;
}

export function CardTitle({ children, className = '' }) {
  return (
    <h3 className={`text-base font-semibold tracking-tight text-foreground ${className}`}>
      {children}
    </h3>
  );
}

export function CardContent({ children, className = '' }) {
  return <div className={`p-5 ${className}`}>{children}</div>;
}
