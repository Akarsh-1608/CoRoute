'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, X, Users, PlusCircle } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';
import { useAuth } from '@/components/layout/AuthProvider.jsx';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card.jsx';
import { Badge, VerifiedBadge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { EmptyState } from '@/components/ui/EmptyState.jsx';
import { ConfirmDialog } from '@/components/ui/Modal.jsx';

export default function MyRidesPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const [rides, setRides] = useState([]);
  const [requestsByRide, setRequestsByRide] = useState({});
  const [expandedRideId, setExpandedRideId] = useState('');
  const [loading, setLoading] = useState(true);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [busyId, setBusyId] = useState('');

  const loadMyRides = useCallback(async () => {
    try {
      const data = await apiFetch('/api/rides/mine');
      setRides(data.rides || []);
    } catch (err) {
      toast({ title: 'Could not load rides', message: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (user) loadMyRides();
    else setLoading(false);
  }, [user, loadMyRides]);

  async function loadRequestsForRide(rideId) {
    if (expandedRideId === rideId) {
      setExpandedRideId('');
      return;
    }
    setExpandedRideId(rideId);
    try {
      const data = await apiFetch(`/api/rides/${rideId}/requests`);
      setRequestsByRide((prev) => ({ ...prev, [rideId]: data.requests || [] }));
    } catch (err) {
      toast({ title: 'Failed to load requests', message: err.message, type: 'error' });
    }
  }

  async function handleApprove(requestId, rideId) {
    setBusyId(requestId);
    try {
      await apiFetch(`/api/requests/${requestId}/approve`, { method: 'POST' });
      toast({ title: 'Seat approved', message: 'Passenger added to ride group.', type: 'success' });
      await loadMyRides();
      const data = await apiFetch(`/api/rides/${rideId}/requests`);
      setRequestsByRide((prev) => ({ ...prev, [rideId]: data.requests || [] }));
    } catch (err) {
      toast({ title: 'Approval failed', message: err.message, type: 'error' });
    } finally {
      setBusyId('');
    }
  }

  async function handleDecline(requestId, rideId) {
    setBusyId(requestId);
    try {
      await apiFetch(`/api/requests/${requestId}/decline`, { method: 'POST' });
      toast({ title: 'Request declined', type: 'info' });
      const data = await apiFetch(`/api/rides/${rideId}/requests`);
      setRequestsByRide((prev) => ({ ...prev, [rideId]: data.requests || [] }));
      await loadMyRides();
    } catch (err) {
      toast({ title: 'Decline failed', message: err.message, type: 'error' });
    } finally {
      setBusyId('');
    }
  }

  async function handleComplete(rideId) {
    setBusyId(rideId);
    try {
      await apiFetch(`/api/rides/${rideId}/complete`, { method: 'POST' });
      toast({ title: 'Ride marked completed!', message: 'Participants can now rate each other.', type: 'success' });
      await loadMyRides();
    } catch (err) {
      toast({ title: 'Failed', message: err.message, type: 'error' });
    } finally {
      setBusyId('');
    }
  }

  async function confirmCancelRide() {
    if (!cancelTarget) return;
    setBusyId(cancelTarget);
    try {
      await apiFetch(`/api/rides/${cancelTarget}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled by host via dashboard' }),
      });
      toast({ title: 'Ride cancelled', message: 'All affected passengers were notified.', type: 'info' });
      setCancelTarget(null);
      await loadMyRides();
    } catch (err) {
      toast({ title: 'Cancel failed', message: err.message, type: 'error' });
    } finally {
      setBusyId('');
    }
  }

  if (authLoading || loading) return <div className="p-8 text-sm text-slate-500">Loading your rides...</div>;
  if (!user) return <div className="p-8 text-sm text-slate-500">Please sign in to manage your rides.</div>;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Hosted Rides</h1>
          <p className="mt-1 text-sm text-slate-600">
            Review passenger requests, manage waitlists, and coordinate confirmed ride groups.
          </p>
        </div>
        <Link
          href="/rides/new"
          className="inline-flex items-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
        >
          <PlusCircle className="h-4 w-4" />
          Publish Ride
        </Link>
      </div>

      {rides.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No hosted rides yet"
          description="Publish your upcoming trip from campus to split fares with verified students."
          action={
            <Link href="/rides/new" className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white">
              Publish Ride
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {rides.map((ride) => {
            const reqs = requestsByRide[ride.id] || [];
            const isExpanded = expandedRideId === ride.id;
            return (
              <Card key={ride.id}>
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle>
                        {ride.pickupLandmarkId?.name} → {ride.destinationName || ride.destinationLandmarkId?.name}
                      </CardTitle>
                      <Badge tone={ride.status === 'open' ? 'emerald' : ride.status === 'cancelled' ? 'rose' : 'slate'}>
                        {ride.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {ride.departureDate} at {ride.departureTime} • {ride.availableSeats}/
                      {ride.totalSeats} seats open • {ride.fareSplit?.formattedPerPerson}/person ({ride.confirmedRiderCount} confirmed)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => loadRequestsForRide(ride.id)}>
                      Requests ({ride.requestCounts?.pending || 0} pending / {ride.requestCounts?.waitlisted || 0} waitlist)
                    </Button>
                    {ride.groupId && (
                      <Link
                        href={`/groups/${ride.groupId}`}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        Group &amp; Chat
                      </Link>
                    )}
                    {['open', 'full'].includes(ride.status) && (
                      <>
                        <Button
                          variant="emerald"
                          size="sm"
                          loading={busyId === ride.id}
                          onClick={() => handleComplete(ride.id)}
                        >
                          Complete
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setCancelTarget(ride.id)}
                        >
                          Cancel
                        </Button>
                      </>
                    )}
                  </div>
                </CardHeader>

                {isExpanded && (
                  <CardContent className="bg-slate-50/70 space-y-3">
                    {reqs.length === 0 ? (
                      <p className="text-sm text-slate-500">No passenger requests for this ride yet.</p>
                    ) : (
                      reqs.map((req) => (
                        <div
                          key={req.id}
                          className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-sm text-slate-900">
                                {req.passenger?.name}
                              </span>
                              <VerifiedBadge isVerified={req.passenger?.isVerified} />
                              <Badge tone={req.status === 'approved' ? 'emerald' : req.status === 'waitlisted' ? 'amber' : 'slate'}>
                                {req.status}
                                {req.waitlistPosition ? ` #${req.waitlistPosition}` : ''}
                              </Badge>
                            </div>
                            <p className="mt-1 text-xs text-slate-600">
                              Seats: {req.seatsRequested} • Rating:{' '}
                              {req.passenger?.ratingCount > 0
                                ? Number(req.passenger.ratingAverage).toFixed(1)
                                : 'New'}{' '}
                              • Completed trips: {req.passenger?.completedRidesCount || 0} • Cancellations:{' '}
                              {req.passenger?.cancelledRequestsCount || 0}
                            </p>
                            {req.message && (
                              <p className="mt-1 text-xs italic text-slate-500">
                                &ldquo;{req.message}&rdquo;
                              </p>
                            )}
                          </div>

                          {(req.status === 'pending' || req.status === 'waitlisted') && (
                            <div className="flex items-center gap-2">
                              {req.status === 'pending' && (
                                <Button
                                  size="sm"
                                  variant="emerald"
                                  loading={busyId === req.id}
                                  onClick={() => handleApprove(req.id, ride.id)}
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Approve
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                loading={busyId === req.id}
                                onClick={() => handleDecline(req.id, ride.id)}
                              >
                                <X className="h-3.5 w-3.5" />
                                Decline
                              </Button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={confirmCancelRide}
        loading={Boolean(busyId)}
        title="Cancel this ride?"
        description="Cancelling will notify all confirmed, pending, and waitlisted passengers and release their reservations."
        confirmLabel="Yes, Cancel Ride"
      />
    </div>
  );
}
