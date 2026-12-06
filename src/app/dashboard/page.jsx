'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  CarFront,
  Compass,
  PlusCircle,
  ShieldAlert,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';
import { useAuth } from '@/components/layout/AuthProvider.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card.jsx';
import { Badge, VerifiedBadge } from '@/components/ui/Badge.jsx';
import { RideCardSkeleton } from '@/components/ui/EmptyState.jsx';

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [myRides, setMyRides] = useState([]);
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
      apiFetch('/api/requests/mine').catch(() => ({ requests: [] })),
      apiFetch('/api/users/profile').catch(() => ({ profile: null })),
    ])
      .then(([ridesData, reqData, profData]) => {
        setMyRides(ridesData.rides || []);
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
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Sign in to view your dashboard</h1>
        <p className="text-sm text-slate-600">
          Manage your rides, seat requests, and confirmed ride groups in one place.
        </p>
        <Link
          href="/login"
          className="inline-block rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Sign in
        </Link>
      </div>
    );
  }

  const approvedGroups = myRequests.filter((r) => r.status === 'approved' && r.groupId);
  const pendingRequests = myRequests.filter((r) => r.status === 'pending' || r.status === 'waitlisted');

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900">Welcome, {user.name}</h1>
            <VerifiedBadge isVerified={user.isVerified} />
          </div>
          <p className="mt-1 text-sm text-slate-600">{user.email}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/rides/search"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Compass className="h-4 w-4 text-sky-600" />
            Find Rides
          </Link>
          <Link
            href="/rides/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
          >
            <PlusCircle className="h-4 w-4" />
            Publish Ride
          </Link>
        </div>
      </div>

      {!user.isVerified && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0" />
            <span>
              Your college email is not verified yet. Verify your account to publish rides and request seats.
            </span>
          </div>
          <Link
            href="/verify-email"
            className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
          >
            Verify Now
          </Link>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Hosted Rides</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{myRides.length}</p>
            </div>
            <CarFront className="h-8 w-8 text-sky-500" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Confirmed Ride Groups</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{approvedGroups.length}</p>
            </div>
            <CheckCircle2 className="h-8 w-8 text-emerald-500" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Pending / Waitlisted</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{pendingRequests.length}</p>
            </div>
            <Bell className="h-8 w-8 text-amber-500" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-slate-500">Completed Trips</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {user.completedRidesCount || 0}
              </p>
            </div>
            <Sparkles className="h-8 w-8 text-indigo-500" />
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Upcoming Hosted Rides</CardTitle>
            <Link href="/my-rides" className="text-xs font-medium text-sky-600 hover:underline">
              Manage all
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {myRides.length === 0 ? (
              <p className="text-sm text-slate-500">You have not published any rides yet.</p>
            ) : (
              myRides.slice(0, 4).map((ride) => (
                <div
                  key={ride.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {ride.pickupLandmarkId?.name} → {ride.destinationName || ride.destinationLandmarkId?.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {ride.departureDate} at {ride.departureTime} • {ride.availableSeats}/
                      {ride.totalSeats} seats left
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {ride.requestCounts?.pending > 0 && (
                      <Badge tone="amber">{ride.requestCounts.pending} pending</Badge>
                    )}
                    {ride.groupId && (
                      <Link
                        href={`/groups/${ride.groupId}`}
                        className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white"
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
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Your Seat Requests &amp; Groups</CardTitle>
            <Link href="/my-requests" className="text-xs font-medium text-sky-600 hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {myRequests.length === 0 ? (
              <p className="text-sm text-slate-500">No active ride requests yet.</p>
            ) : (
              myRequests.slice(0, 4).map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {req.ride?.pickupLandmarkId?.name} → {req.ride?.destinationName || req.ride?.destinationLandmarkId?.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {req.ride?.departureDate} at {req.ride?.departureTime} • Status:{' '}
                      <span className="font-medium capitalize">{req.status}</span>
                      {req.waitlistPosition ? ` (#${req.waitlistPosition})` : ''}
                    </p>
                  </div>
                  {req.groupId ? (
                    <Link
                      href={`/groups/${req.groupId}`}
                      className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white"
                    >
                      Open Group
                    </Link>
                  ) : (
                    <Link
                      href={`/rides/${req.ride?.id}`}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700"
                    >
                      View Ride
                    </Link>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {profile?.searchHistory?.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Recent Destination Searches</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {profile.searchHistory.map((item, idx) => (
              <Link
                key={`${item.query}-${idx}`}
                href={`/rides/search?q=${encodeURIComponent(item.query)}`}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-700"
              >
                {item.query}
              </Link>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
