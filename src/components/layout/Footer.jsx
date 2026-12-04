import Link from 'next/link';
import { Navigation } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-slate-200/80 bg-white py-8 text-sm text-slate-500">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-900 text-white">
            <Navigation className="h-3 w-3" />
          </span>
          <span className="font-semibold text-slate-900">CoRoute</span>
          <span className="text-slate-400">•</span>
          <span>Campus &amp; City Shared Transit</span>
        </div>
        <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600">
          <Link href="/rides/search" className="transition-colors hover:text-slate-950">
            Route Planner
          </Link>
          <Link href="/rides/new" className="transition-colors hover:text-slate-950">
            Publish a Ride
          </Link>
          <Link href="/analytics/matching" className="transition-colors hover:text-slate-950">
            Matching Analytics
          </Link>
        </div>
      </div>
    </footer>
  );
}
