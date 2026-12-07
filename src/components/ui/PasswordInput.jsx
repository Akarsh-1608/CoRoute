'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

/**
 * Password input with an independent show/hide visibility toggle button.
 */
export function PasswordInput({ label, error, hint, className = '', id, ...props }) {
  const [visible, setVisible] = useState(false);
  const inputId = id || props.name || label?.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-medium text-muted-foreground">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={inputId}
          type={visible ? 'text' : 'password'}
          className={`w-full min-h-[42px] rounded-xl border border-border bg-surface-elevated py-2 pl-3.5 pr-10 text-sm text-foreground placeholder:text-muted transition-colors hover:border-border-strong focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 disabled:opacity-50 ${
            error ? 'border-destructive focus:border-destructive focus:ring-destructive/25' : ''
          } ${className}`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex items-center px-3 text-muted transition-colors hover:text-foreground focus-visible:text-primary focus-visible:outline-none cursor-pointer"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
      {error && <p className="text-xs text-destructive-foreground">{error}</p>}
    </div>
  );
}
