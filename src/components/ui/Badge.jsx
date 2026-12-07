import { ShieldCheck } from 'lucide-react';

export function Badge({ children, tone = 'slate', className = '' }) {
  const tones = {
    slate: 'bg-surface-secondary text-muted-foreground border-border',
    coral: 'bg-primary-subtle text-primary border-primary-border',
    lime: 'bg-lime text-lime-foreground border-lime-border font-semibold',
    limeSoft: 'bg-lime-surface text-foreground border-lime-border',
    sky: 'bg-primary-subtle text-primary border-primary-border',
    emerald: 'bg-success-surface text-success-foreground border-success/30',
    amber: 'bg-warning-surface text-warning-foreground border-warning/30',
    rose: 'bg-destructive-surface text-destructive-foreground border-destructive/30',
    indigo: 'bg-surface-secondary text-foreground border-border-strong',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums ${
        tones[tone] || tones.slate
      } ${className}`}
    >
      {children}
    </span>
  );
}

export function VerifiedBadge({ isVerified }) {
  if (!isVerified) {
    return <Badge tone="amber">Unverified</Badge>;
  }
  return (
    <Badge tone="emerald">
      <ShieldCheck className="h-3 w-3 text-success" />
      Verified
    </Badge>
  );
}
