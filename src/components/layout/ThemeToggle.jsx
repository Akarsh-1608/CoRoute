'use client';

import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from './ThemeProvider.jsx';

const OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export function ThemeToggle({ showLabels = false, className = '' }) {
  const { theme, setTheme } = useTheme();

  return (
    <div
      role="group"
      aria-label="Color theme"
      className={`inline-flex items-center rounded-xl border border-border bg-surface p-1 ${className}`}
    >
      {OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = theme === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => setTheme(opt.value)}
            aria-label={`${opt.label} theme`}
            aria-pressed={active}
            title={`${opt.label} mode`}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg transition-colors cursor-pointer ${
              showLabels ? 'min-h-9 px-2 sm:px-3 py-1.5 text-xs font-medium flex-1' : 'h-8 w-8'
            } ${
              active
                ? 'bg-surface-elevated text-foreground shadow-xs border border-border'
                : 'text-muted hover:text-foreground border border-transparent'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            {showLabels && <span>{opt.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
