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
      toast({ title: 'Ride marked completed', message: 'Participants can now rate each other.', type: 'success' });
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

  if (authLoading || loading) return <div className="mx-auto max-w-[1280px] px-4 py-12 text-[14px] text-muted-foreground">Loading your rides...</div>;
  if (!user) return <div className="mx-auto max-w-[1280px] px-4 py-12 text-[14px] text-muted-foreground">Please sign in to manage your rides.</div>;

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 space-y-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[12px] font-medium uppercase tracking-[0.4px] text-muted-foreground">Host Management</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.5px] text-foreground sm:text-[28px] break-words">
            My hosted rides
          </h1>
          <p className="mt-1 text-[14px] text-muted-foreground">
            Review passenger requests, manage waitlists, and coordinate confirmed ride groups.
          </p>
        </div>
        <Link
          href="/rides/new"
          className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary px-4 py-2 text-[14px] font-medium text-primary-foreground hover:bg-primary-hover transition-colors"
        >
          <PlusCircle className="h-4 w-4" />
          Publish ride
        </Link>
      </div>

      {rides.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No hosted rides yet"
          description="Publish your upcoming trip from campus to split fares with verified students."
          action={
            <Link
              href="/rides/new"
              className="inline-flex min-h-10 items-center rounded-xl bg-primary px-4 py-2 text-[14px] font-medium text-primary-foreground hover:bg-primary-hover transition-colors"
            >
              Publish ride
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
                <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="break-words">
                        {ride.pickupLandmarkId?.name} → {ride.destinationName || ride.destinationLandmarkId?.name}
                      </CardTitle>
                      <Badge tone={ride.status === 'open' ? 'emerald' : ride.status === 'cancelled' ? 'rose' : 'slate'}>
                        {ride.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[12px] text-muted-foreground tabular-nums break-words">
                      {ride.departureDate} at {ride.departureTime} • {ride.availableSeats}/
                      {ride.totalSeats} seats open • {ride.fareSplit?.formattedPerPerson}/person ({ride.confirmedRiderCount} confirmed)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => loadRequestsForRide(ride.id)} className="text-left sm:text-center">
                      Requests ({ride.requestCounts?.pending || 0} pending / {ride.requestCounts?.waitlisted || 0} waitlist)
                    </Button>
                    {ride.groupId && (
                      <Link
                        href={`/groups/${ride.groupId}`}
                        className="inline-flex min-h-8 items-center rounded-lg border border-border bg-surface-secondary px-3 py-1.5 text-[12px] font-medium text-foreground hover:border-border-strong hover:bg-surface-elevated transition-colors"
                      >
                        Group &amp; chat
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
                  <CardContent className="bg-surface-secondary space-y-3">
                    {reqs.length === 0 ? (
                      <p className="text-[14px] text-muted-foreground">No passenger requests for this ride yet.</p>
                    ) : (
                      reqs.map((req) => (
                        <div
                          key={req.id}
                          className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface p-3.5 sm:flex-row sm:items-center"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-[14px] text-foreground">
                                {req.passenger?.name}
                              </span>
                              <VerifiedBadge isVerified={req.passenger?.isVerified} />
                              <Badge tone={req.status === 'approved' ? 'emerald' : req.status === 'waitlisted' ? 'amber' : 'slate'}>
                                {req.status}
                                {req.waitlistPosition ? ` #${req.waitlistPosition}` : ''}
                              </Badge>
                            </div>
                            <p className="mt-1 text-[12px] text-muted-foreground tabular-nums">
                              Seats: {req.seatsRequested} • Rating:{' '}
                              {req.passenger?.ratingCount > 0
                                ? Number(req.passenger.ratingAverage).toFixed(1)
                                : 'New'}{' '}
                              • Completed trips: {req.passenger?.completedRidesCount || 0} • Cancellations:{' '}
                              {req.passenger?.cancelledRequestsCount || 0}
                            </p>
                            {req.message && (
                              <p className="mt-1 text-[12px] italic text-foreground/85">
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
                                variant="secondary"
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
