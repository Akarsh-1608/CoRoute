export function Input({ label, error, hint, className = '', id, ...props }) {
  const inputId = id || props.name;
  return (
    <div className="min-w-0 w-full space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-medium text-muted-foreground break-words">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`w-full max-w-full min-w-0 min-h-[42px] rounded-xl border border-border bg-surface-elevated px-3.5 py-2 text-sm text-foreground placeholder:text-muted transition-colors hover:border-border-strong focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:opacity-50 ${
          error ? 'border-destructive focus:border-destructive focus:ring-destructive/25' : ''
        } ${className}`}
        {...props}
      />
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
      {error && <p className="text-xs text-destructive-foreground">{error}</p>}
    </div>
  );
}

export function Select({ label, error, children, className = '', id, ...props }) {
  const selectId = id || props.name;
  return (
    <div className="min-w-0 w-full space-y-1.5">
      {label && (
        <label htmlFor={selectId} className="block text-xs font-medium text-muted-foreground break-words">
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`w-full max-w-full min-w-0 min-h-[42px] rounded-xl border border-border bg-surface-elevated px-3.5 py-2 text-sm text-foreground transition-colors hover:border-border-strong focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 ${
          error ? 'border-destructive' : ''
        } ${className}`}
        {...props}
      >
        {children}
      </select>
      {error && <p className="text-xs text-destructive-foreground">{error}</p>}
    </div>
  );
}

export function Textarea({ label, error, className = '', id, ...props }) {
  const areaId = id || props.name;
  return (
    <div className="min-w-0 w-full space-y-1.5">
      {label && (
        <label htmlFor={areaId} className="block text-xs font-medium text-muted-foreground break-words">
          {label}
        </label>
      )}
      <textarea
        id={areaId}
        className={`w-full max-w-full min-w-0 rounded-xl border border-border bg-surface-elevated px-3.5 py-2 text-sm text-foreground placeholder:text-muted transition-colors hover:border-border-strong focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 ${
          error ? 'border-destructive' : ''
        } ${className}`}
        {...props}
      />
      {error && <p className="text-xs text-destructive-foreground">{error}</p>}
    </div>
  );
}
