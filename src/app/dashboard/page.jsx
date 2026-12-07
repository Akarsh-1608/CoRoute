'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Bell,
  CarFront,
  Compass,
  PlusCircle,
  ShieldAlert,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';
import { useAuth } from '@/components/layout/AuthProvider.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card.jsx';
import { Badge, VerifiedBadge } from '@/components/ui/Badge.jsx';
import { RideCardSkeleton } from '@/components/ui/EmptyState.jsx';

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [myRides, setMyRides] = useState([]);
  const [availableRides, setAvailableRides] = useState([]);
  const [myRequests, setMyRequests] = useState([]);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    Promise.all([
      apiFetch('/api/rides/mine').catch(() => ({ rides: [] })),
      apiFetch('/api/rides?limit=4&status=open').catch(() => ({ rides: [] })),
      apiFetch('/api/requests/mine').catch(() => ({ requests: [] })),
      apiFetch('/api/users/profile').catch(() => ({ profile: null })),
    ])
      .then(([ridesData, availData, reqData, profData]) => {
        setMyRides(ridesData.rides || []);
        setAvailableRides(availData.rides || []);
        setMyRequests(reqData.requests || []);
        setProfile(profData.profile || null);
      })
      .finally(() => setLoading(false));
  }, [user]);

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 space-y-4 sm:px-6 lg:px-8">
        <RideCardSkeleton />
        <RideCardSkeleton />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Sign in to view your dashboard
        </h1>
        <p className="text-sm text-muted">
          Manage your rides, seat requests, and confirmed ride groups in one place.
        </p>
        <Link
          href="/login"
          className="inline-flex min-h-10 items-center rounded-xl bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:bg-primary-hover"
        >
          Sign in
        </Link>
      </div>
    );
  }

  const approvedGroups = myRequests.filter((r) => r.status === 'approved' && r.groupId);
  const pendingRequests = myRequests.filter((r) => r.status === 'pending' || r.status === 'waitlisted');

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-center">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Student Workspace
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl break-words">
              Welcome back, {user.name}
            </h1>
            <VerifiedBadge isVerified={user.isVerified} />
          </div>
          <p className="mt-0.5 text-sm text-muted break-all">{user.email}</p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            href="/rides/search"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-border bg-surface-elevated px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-secondary"
          >
            <Compass className="h-4 w-4 text-primary" />
            Find rides
          </Link>
          <Link
            href="/rides/new"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            <PlusCircle className="h-4 w-4" />
            Offer a ride
          </Link>
        </div>
      </div>

      {!user.isVerified && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/35 bg-warning-surface px-4 py-3 text-sm text-warning-foreground">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-4.5 w-4.5 shrink-0" />
            <span>
              Your email is not verified yet. Verify your account to publish rides and request seats.
            </span>
          </div>
          <Link
            href="/verify-email"
            className="inline-flex min-h-8 items-center rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            Verify now
          </Link>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/my-rides" className="block group">
          <Card className="transition-colors group-hover:border-border-strong group-hover:bg-surface">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-muted">Hosted Rides</p>
                <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
                  {myRides.length}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-subtle text-primary">
                <CarFront className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/my-requests" className="block group">
          <Card className="transition-colors group-hover:border-border-strong group-hover:bg-surface">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-muted">Active Groups</p>
                <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
                  {approvedGroups.length}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-success-surface text-success">
                <CheckCircle2 className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/my-requests" className="block group">
          <Card className="transition-colors group-hover:border-border-strong group-hover:bg-surface">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-muted">Pending / Waitlisted</p>
                <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
                  {pendingRequests.length}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-warning-surface text-warning">
                <Clock className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </Link>

        <Link href="/notifications" className="block group">
          <Card className="transition-colors group-hover:border-border-strong group-hover:bg-surface">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-muted">Completed Trips</p>
                <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
                  {user.completedRidesCount || 0}
                </p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-secondary text-muted-foreground">
                <Bell className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Upcoming Hosted Rides</CardTitle>
            <Link href="/my-rides" className="text-xs font-medium text-primary hover:underline shrink-0">
              Manage all
            </Link>
          </CardHeader>
          <CardContent className="divide-y divide-border p-0">
            {myRides.length === 0 ? (
              <p className="p-4 sm:p-5 text-sm text-muted">You have not published any rides yet.</p>
            ) : (
              myRides.slice(0, 4).map((ride) => (
                <div
                  key={ride.id}
                  className="flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground break-words">
                      {ride.pickupLandmarkId?.name} → {ride.destinationName || ride.destinationLandmarkId?.name}
                    </p>
                    <p className="mt-0.5 text-xs text-muted tabular-nums">
                      {ride.departureDate} at {ride.departureTime} • {ride.availableSeats}/
                      {ride.totalSeats} seats open
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {ride.requestCounts?.pending > 0 && (
                      <Badge tone="amber">{ride.requestCounts.pending} pending</Badge>
                    )}
                    {ride.groupId && (
                      <Link
                        href={`/groups/${ride.groupId}`}
                        className="inline-flex min-h-8 items-center rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground hover:bg-surface-secondary"
                      >
                        Group
                      </Link>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Seat Requests &amp; Active Groups</CardTitle>
            <Link href="/my-requests" className="text-xs font-medium text-primary hover:underline shrink-0">
              View all
            </Link>
          </CardHeader>
          <CardContent className="divide-y divide-border p-0">
            {myRequests.length === 0 ? (
              <p className="p-4 sm:p-5 text-sm text-muted">No active ride requests yet.</p>
            ) : (
              myRequests.slice(0, 4).map((req) => (
                <div
                  key={req.id}
                  className="flex flex-col gap-2.5 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground break-words">
                      {req.ride?.pickupLandmarkId?.name} → {req.ride?.destinationName || req.ride?.destinationLandmarkId?.name}
                    </p>
                    <p className="mt-0.5 text-xs text-muted tabular-nums">
                      {req.ride?.departureDate} at {req.ride?.departureTime} •{' '}
                      <span className="capitalize font-medium text-foreground">{req.status}</span>
                      {req.waitlistPosition ? ` (#${req.waitlistPosition})` : ''}
                    </p>
                  </div>
                  {req.groupId ? (
                    <Link
                      href={`/groups/${req.groupId}`}
                      className="inline-flex min-h-8 items-center rounded-lg bg-success px-2.5 py-1 text-xs font-medium text-success-foreground hover:opacity-90 shrink-0"
                    >
                      Open group
                    </Link>
                  ) : (
                    <Link
                      href={`/rides/${req.ride?.id}`}
                      className="inline-flex min-h-8 items-center rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground hover:bg-surface-secondary shrink-0"
                    >
                      View ride
                    </Link>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Available Campus Rides</CardTitle>
            <Link href="/rides/search" className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline shrink-0">
              Explore all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="divide-y divide-border p-0">
            {availableRides.length === 0 ? (
              <p className="p-4 sm:p-5 text-sm text-muted">No open campus departures right now.</p>
            ) : (
              availableRides.map((ride) => (
                <Link
                  key={ride.id || ride._id}
                  href={`/rides/${ride.id || ride._id}`}
                  className="flex flex-col gap-1.5 px-4 py-3.5 transition-colors hover:bg-surface sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground break-words">
                      {ride.pickupLandmarkId?.name || 'Campus Pickup'} →{' '}
                      {ride.destinationName || ride.destinationLandmarkId?.name || 'Destination'}
                    </p>
                    <p className="mt-0.5 text-xs text-muted tabular-nums">
                      {ride.departureDate} at {ride.departureTime} • {ride.availableSeats}/{ride.totalSeats} open • Host: {ride.host?.name || 'Student'}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-primary shrink-0 tabular-nums">
                    {ride.estimatedFareWithYou?.formattedPerPerson || ride.currentFareSplit?.formattedPerPerson || `₹${ride.totalEstimatedFare}`}
                  </span>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {profile?.searchHistory?.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-muted">Recent searches</p>
                <div className="flex flex-wrap gap-2">
                  {profile.searchHistory.slice(0, 6).map((item, idx) => (
                    <Link
                      key={`${item.query}-${idx}`}
                      href={`/rides/search?q=${encodeURIComponent(item.query)}`}
                      className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted-foreground hover:border-border-strong hover:text-foreground"
                    >
                      {item.query}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {profile?.recentRideIds?.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-medium text-muted">Recently viewed routes</p>
                <div className="space-y-2">
                  {profile.recentRideIds.slice(0, 3).map((r) => (
                    <Link
                      key={r._id}
                      href={`/rides/${r._id}`}
                      className="flex flex-col gap-1 rounded-xl border border-border bg-surface px-3 py-2 text-xs hover:border-border-strong sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="min-w-0 break-words font-medium text-foreground">
                        {r.pickupLandmarkId?.name || 'Campus'} → {r.destinationName || r.destinationLandmarkId?.name || 'Destination'}
                      </span>
                      <span className="shrink-0 text-muted sm:ml-2 tabular-nums">
                        {r.departureDate}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {!profile?.searchHistory?.length && !profile?.recentRideIds?.length && (
              <p className="text-sm text-muted">
                Your recent destination searches and viewed routes will appear here.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
