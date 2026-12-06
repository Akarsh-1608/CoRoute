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
import { Card } from '@/components/ui/Card.jsx';
import { Badge, VerifiedBadge } from '@/components/ui/Badge.jsx';
import { calculateDistanceKm, estimateTravelDuration } from '@/lib/geo.js';

export function RideCard({ ride }) {
  const pickup = ride.pickupLandmarkId || {};
  const dest = ride.destinationLandmarkId || {};
  const pickupName = pickup.name || 'Departure Point';
  const destName = ride.destinationName || dest.name || 'Destination';
  const destLat = ride.destinationLatitude ?? dest.latitude ?? ride.destinationCoordinates?.latitude ?? null;
  const destLng = ride.destinationLongitude ?? dest.longitude ?? ride.destinationCoordinates?.longitude ?? null;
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
    open: 'emerald',
    full: 'amber',
    completed: 'indigo',
    cancelled: 'rose',
  };

  return (
    <Card className="group flex flex-col justify-between transition-all duration-150 hover:border-slate-300 hover:shadow-md">
      <div className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <span className="inline-block h-2 w-2 rounded-full bg-blue-600 shrink-0" />
              <span className="truncate text-slate-700">{pickupName}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-600 shrink-0" />
              <h3 className="truncate text-base font-semibold tracking-tight text-slate-950">
                {destName}
              </h3>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5 shrink-0">
            {match && (
              <Badge tone="sky" className="font-semibold">
                <Sparkles className="h-3 w-3" />
                {Math.round(match.finalScore)}% Match
              </Badge>
            )}
            <Badge tone={statusTone[ride.status] || 'slate'} className="capitalize">
              {ride.status === 'full' ? 'Waitlist Open' : ride.status}
            </Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs font-medium text-slate-600 tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            {ride.departureDate}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            {ride.departureTime}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-slate-400" />
            {ride.availableSeats}/{ride.totalSeats} left
          </span>
          {routeDistanceKm !== null && (
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <Route className="h-3.5 w-3.5 text-blue-600" />
              {routeDistanceKm} km{travelDuration ? ` • ${travelDuration.label}` : ''}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
          <div>
            <p className="text-[11px] font-medium text-slate-500">Est. fare / person</p>
            <p className="text-lg font-bold tracking-tight text-slate-950 tabular-nums">
              {estWithYou?.formattedPerPerson ||
                currentSplit?.formattedPerPerson ||
                `₹${ride.totalEstimatedFare}`}
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums">
              Total {currentSplit?.formattedTotal || `₹${ride.totalEstimatedFare}`} • Est. split
            </p>
          </div>

          <div className="text-right">
            <div className="flex items-center justify-end gap-1.5">
              <span className="text-sm font-medium text-slate-900">
                {host.name || 'Student Host'}
              </span>
              <VerifiedBadge isVerified={host.isVerified} />
            </div>
            <div className="mt-1 flex items-center justify-end gap-2 text-xs text-slate-500 tabular-nums">
              <span className="inline-flex items-center gap-0.5 font-medium text-amber-600">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                {host.ratingCount > 0 ? Number(host.ratingAverage).toFixed(1) : 'New'}
              </span>
              <span>• {host.completedRidesCount || 0} trips</span>
            </div>
          </div>
        </div>

        {match && (
          <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3 space-y-2">
            <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
              <div className="rounded-lg border border-blue-100/80 bg-white px-2 py-1.5">
                <div className="text-[10px] font-medium text-slate-500">Dest (50%)</div>
                <div className="font-semibold text-slate-900">
                  {match.componentScores?.destinationScore ?? 0}/100
                </div>
              </div>
              <div className="rounded-lg border border-blue-100/80 bg-white px-2 py-1.5">
                <div className="text-[10px] font-medium text-slate-500">Time (30%)</div>
                <div className="font-semibold text-slate-900">
                  {match.componentScores?.timeScore ?? 0}/100
                </div>
              </div>
              <div className="rounded-lg border border-blue-100/80 bg-white px-2 py-1.5">
                <div className="text-[10px] font-medium text-slate-500">Pickup (20%)</div>
                <div className="font-semibold text-slate-900">
                  {match.componentScores?.pickupScore ?? 0}/100
                </div>
              </div>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">{match.explanation}</p>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 bg-slate-50/40 rounded-b-2xl">
        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 truncate">
          {ride.vehicleInfo?.makeModel ? (
            <>
              <Car className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span className="truncate">
                {ride.vehicleInfo.makeModel} ({ride.vehicleInfo.vehicleType})
              </span>
            </>
          ) : (
            <>
              <Navigation className="h-3.5 w-3.5 text-slate-400 shrink-0" />
              <span>Shared Ride</span>
            </>
          )}
        </span>
        <Link
          href={`/rides/${ride.id || ride._id}`}
          className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 shrink-0"
        >
          View Route
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
        </Link>
      </div>
    </Card>
  );
}
