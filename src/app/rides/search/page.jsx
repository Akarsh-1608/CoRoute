'use client';

import { Suspense } from 'react';
import { RoutePlanner } from '@/components/rides/RoutePlanner.jsx';

export default function RideSearchPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">
          Route Planner &amp; Ride Discovery
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Search real-world departure and destination locations, inspect route distance, and rank rides transparently.
        </p>
      </div>

      <Suspense fallback={<div className="p-8 text-sm text-slate-500">Loading route planner...</div>}>
        <RoutePlanner variant="full" />
      </Suspense>
    </div>
  );
}
