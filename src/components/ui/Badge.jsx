import { ShieldCheck } from 'lucide-react';

export function Badge({ children, tone = 'slate', className = '' }) {
  const tones = {
    slate: 'bg-slate-100/80 text-slate-700 border-slate-200/80',
    sky: 'bg-blue-50 text-blue-700 border-blue-200/80',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
    amber: 'bg-amber-50 text-amber-800 border-amber-200/80',
    rose: 'bg-rose-50 text-rose-700 border-rose-200/80',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums ${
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
      <ShieldCheck className="h-3 w-3" />
      Verified
    </Badge>
  );
}
