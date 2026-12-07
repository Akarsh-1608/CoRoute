import Link from 'next/link';
import { Navigation } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-border bg-surface py-10 text-sm text-muted">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Navigation className="h-3.5 w-3.5" />
            <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-surface bg-lime" />
          </span>
          <span className="font-semibold text-foreground">CoRoute</span>
          <span className="text-muted">•</span>
          <span className="text-xs sm:text-sm">Campus &amp; City Shared Mobility</span>
        </div>

        <nav className="flex flex-wrap items-center gap-6 text-xs font-medium text-muted-foreground" aria-label="Footer links">
          <Link href="/rides/search" className="transition-colors hover:text-foreground">
            Find Rides
          </Link>
          <Link href="/rides/new" className="transition-colors hover:text-foreground">
            Offer a Ride
          </Link>
          <Link href="/analytics/matching" className="transition-colors hover:text-foreground">
            Matching Lab
          </Link>
          <Link href="/dashboard" className="transition-colors hover:text-foreground">
            Dashboard
          </Link>
        </nav>
      </div>
    </footer>
  );
}
