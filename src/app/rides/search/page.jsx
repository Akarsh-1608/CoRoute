'use client';

import { Suspense } from 'react';
import { RoutePlanner } from '@/components/rides/RoutePlanner.jsx';

export default function RideSearchPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6 sm:px-6 lg:px-8">
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Route Discovery
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Find shared rides from campus
        </h1>
        <p className="text-sm text-muted">
          Select an approved campus pickup point, search or pin any real destination, and inspect route match scores.
        </p>
      </div>

      <Suspense fallback={<div className="p-8 text-sm text-muted">Loading route planner...</div>}>
        <RoutePlanner variant="full" />
      </Suspense>
    </div>
  );
}
