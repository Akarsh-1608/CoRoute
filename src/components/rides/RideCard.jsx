import Link from 'next/link';
import {
  ArrowRight,
  Calendar,
  Car,
  Clock,
  Navigation,
  Route,
  Sparkles,
  Star,
  Users,
} from 'lucide-react';
import { Badge, VerifiedBadge } from '@/components/ui/Badge.jsx';
import { calculateDistanceKm, estimateTravelDuration } from '@/lib/geo.js';

export function RideCard({ ride, selected = false, onSelect = null }) {
  const pickup = ride.pickupLandmarkId || {};
  const dest = ride.destinationLandmarkId || {};
  const pickupName = pickup.name || 'Departure Point';
  const destName = ride.destinationName || dest.name || 'Destination';
  const destLat =
    ride.destinationLatitude ?? dest.latitude ?? ride.destinationCoordinates?.latitude ?? null;
  const destLng =
    ride.destinationLongitude ?? dest.longitude ?? ride.destinationCoordinates?.longitude ?? null;
  const host = ride.host || ride.hostId || {};
  const match = ride.match;
  const estWithYou = ride.estimatedFareWithYou;
  const currentSplit = ride.currentFareSplit;

  const routeDistanceKm = calculateDistanceKm(
    pickup.latitude,
    pickup.longitude,
    destLat,
    destLng
  );
  const travelDuration = estimateTravelDuration(routeDistanceKm);

  const statusTone = {
    open: 'limeSoft',
    full: 'amber',
    completed: 'slate',
    cancelled: 'rose',
  };

  const isInteractive = typeof onSelect === 'function';

  function handleKeyDown(e) {
    if (!isInteractive) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(ride);
    }
  }

  return (
    <article
      role={isInteractive ? 'button' : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      aria-pressed={isInteractive ? selected : undefined}
      onClick={isInteractive ? () => onSelect(ride) : undefined}
      onKeyDown={handleKeyDown}
      className={`group flex flex-col justify-between rounded-2xl border transition-all duration-150 ${
        isInteractive
          ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
          : ''
      } ${
        selected
          ? 'border-primary bg-background dark:bg-lime-surface/40 shadow-[var(--shadow-md)] ring-2 ring-primary/25 scale-[1.01]'
          : 'border-border bg-surface-elevated shadow-[var(--shadow-sm)] hover:-translate-y-0.5 hover:border-primary/55 hover:shadow-[var(--shadow-md)]'
      }`}
    >
      <div className="p-4 sm:p-5 space-y-3.5 min-w-0">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 flex gap-2.5">
            <div className="mt-1 flex flex-col items-center shrink-0" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-lime border border-lime-border" />
              <span className="my-0.5 h-4 w-px border-l border-dashed border-border-strong" />
              <span className="h-2.5 w-2.5 rounded-full bg-primary" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs font-medium text-muted-foreground break-words leading-snug">
                {pickupName}
              </p>
              <h3 className="text-base font-bold tracking-tight text-foreground break-words leading-snug">
                {destName}
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:flex-col sm:items-end shrink-0">
            {match && (
              <Badge tone="coral">
                <Sparkles className="h-3 w-3" />
                {Math.round(match.finalScore)}% Match
              </Badge>
            )}
            {ride.status === 'open' ? (
              <Badge tone="lime" className="gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-lime-foreground animate-pulse" />
                {ride.availableSeats}/{ride.totalSeats} seats
              </Badge>
            ) : (
              <Badge tone={statusTone[ride.status] || 'slate'} className="capitalize">
                {ride.status === 'full' ? 'Waitlist Open' : ride.status}
              </Badge>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs font-medium text-muted tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-foreground/90">
            <Calendar className="h-3.5 w-3.5 text-primary" />
            {ride.departureDate}
          </span>
          <span className="inline-flex items-center gap-1.5 text-foreground/90">
            <Clock className="h-3.5 w-3.5 text-primary" />
            {ride.departureTime}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" />
            {ride.availableSeats}/{ride.totalSeats} open
          </span>
          {routeDistanceKm !== null && (
            <span className="inline-flex items-center gap-1.5 text-foreground">
              <Route className="h-3.5 w-3.5 text-primary" />
              {routeDistanceKm} km{travelDuration ? ` • ${travelDuration.label}` : ''}
            </span>
          )}
        </div>

        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
            selected
              ? 'border-lime-border bg-surface-elevated'
              : 'border-border bg-surface-secondary/45'
          }`}
        >
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted">
              Fare / rider
            </p>
            <p className="text-xl font-bold tracking-tight text-foreground tabular-nums">
              {estWithYou?.formattedPerPerson ||
                currentSplit?.formattedPerPerson ||
                `₹${ride.totalEstimatedFare}`}
            </p>
            <p className="text-[11px] text-muted tabular-nums">
              Total {currentSplit?.formattedTotal || `₹${ride.totalEstimatedFare}`} • Split est.
            </p>
          </div>

          <div className="text-right">
            <div className="flex items-center justify-end gap-1.5">
              <span className="text-sm font-semibold text-foreground">
                {host.name || 'Student Host'}
              </span>
              <VerifiedBadge isVerified={host.isVerified} />
            </div>
            <div className="mt-1 flex items-center justify-end gap-2 text-xs text-muted tabular-nums">
              <span className="inline-flex items-center gap-0.5 font-medium text-warning-foreground">
                <Star className="h-3.5 w-3.5 fill-warning text-warning" />
                {host.ratingCount > 0 ? Number(host.ratingAverage).toFixed(1) : 'New'}
              </span>
              <span>• {host.completedRidesCount || 0} trips</span>
            </div>
          </div>
        </div>

        {match && (
          <div className="rounded-xl border border-primary-border bg-primary-subtle p-3 space-y-2">
            <div className="grid grid-cols-1 gap-2 text-center text-xs tabular-nums sm:grid-cols-3">
              <div className="rounded-lg border border-border bg-surface-elevated px-2 py-1.5">
                <div className="text-[10px] text-muted">Dest (50%)</div>
                <div className="font-semibold text-foreground">
                  {match.componentScores?.destinationScore ?? 0}/100
                </div>
              </div>
              <div className="rounded-lg border border-border bg-surface-elevated px-2 py-1.5">
                <div className="text-[10px] text-muted">Time (30%)</div>
                <div className="font-semibold text-foreground">
                  {match.componentScores?.timeScore ?? 0}/100
                </div>
              </div>
              <div className="rounded-lg border border-border bg-surface-elevated px-2 py-1.5">
                <div className="text-[10px] text-muted">Pickup (20%)</div>
                <div className="font-semibold text-foreground">
                  {match.componentScores?.pickupScore ?? 0}/100
                </div>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed">{match.explanation}</p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-border bg-surface px-4 py-3 sm:px-5 rounded-b-2xl">
        <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-xs text-muted">
          {ride.vehicleInfo?.makeModel ? (
            <>
              <Car className="h-3.5 w-3.5 shrink-0 text-foreground/70" />
              <span className="break-words">
                {ride.vehicleInfo.makeModel} ({ride.vehicleInfo.vehicleType})
              </span>
            </>
          ) : (
            <>
              <Navigation className="h-3.5 w-3.5 shrink-0 text-foreground/70" />
              <span>Shared Ride</span>
            </>
          )}
        </span>
        <Link
          href={`/rides/${ride.id || ride._id}`}
          onClick={(e) => e.stopPropagation()}
          className="inline-flex min-h-8 items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 shrink-0"
        >
          View route
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
        </Link>
      </div>
    </article>
  );
}
