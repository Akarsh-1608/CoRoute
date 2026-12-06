'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Compass } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';
import { useAuth } from '@/components/layout/AuthProvider.jsx';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Card, CardContent } from '@/components/ui/Card.jsx';
import { Badge, VerifiedBadge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { EmptyState } from '@/components/ui/EmptyState.jsx';

export default function MyRequestsPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  const loadRequests = useCallback(async () => {
    try {
      const data = await apiFetch('/api/requests/mine');
      setRequests(data.requests || []);
    } catch (err) {
      toast({ title: 'Could not load requests', message: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    if (user) loadRequests();
    else setLoading(false);
  }, [user, loadRequests]);

  async function handleCancel(requestId) {
    setBusyId(requestId);
    try {
      await apiFetch(`/api/requests/${requestId}/cancel`, { method: 'POST' });
      toast({ title: 'Request cancelled', message: 'Any reserved seats were released.', type: 'info' });
      await loadRequests();
    } catch (err) {
      toast({ title: 'Cancel failed', message: err.message, type: 'error' });
    } finally {
      setBusyId('');
    }
  }

  async function handleClaim(requestId) {
    setBusyId(requestId);
    try {
      const data = await apiFetch(`/api/requests/${requestId}/claim`, { method: 'POST' });
      toast({ title: 'Seat claimed!', message: 'You are now confirmed in the ride group.', type: 'success' });
      await loadRequests();
      if (data.groupId) {
        // user can open group immediately
      }
    } catch (err) {
      toast({ title: 'Could not claim seat', message: err.message, type: 'error' });
    } finally {
      setBusyId('');
    }
  }

  if (authLoading || loading) return <div className="p-8 text-sm text-slate-500">Loading requests...</div>;
  if (!user) return <div className="p-8 text-sm text-slate-500">Sign in to view your seat requests.</div>;

  const toneMap = {
    approved: 'emerald',
    pending: 'sky',
    waitlisted: 'amber',
    declined: 'rose',
    cancelled: 'slate',
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6 sm:px-6 lg:px-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Seat Requests &amp; Bookings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Track approvals, waitlist queue positions, and open confirmed ride group chats.
        </p>
      </div>

      {requests.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No requests yet"
          description="Search for compatible campus rides and request a seat."
          action={
            <Link href="/rides/search" className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white">
              Find Rides
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {requests.map((req) => {
            const hasSeatOffer =
              req.status === 'waitlisted' &&
              req.seatOfferedAt &&
              (!req.seatOfferExpiresAt || new Date(req.seatOfferExpiresAt) > new Date());

            return (
              <Card key={req.id}>
                <CardContent className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-slate-900">
                        {req.ride?.pickupLandmarkId?.name} → {req.ride?.destinationName || req.ride?.destinationLandmarkId?.name}
                      </span>
                      <Badge tone={toneMap[req.status] || 'slate'} className="capitalize">
                        {req.status}
                        {req.waitlistPosition ? ` #${req.waitlistPosition}` : ''}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500">
                      {req.ride?.departureDate} at {req.ride?.departureTime} • {req.seatsRequested} seat(s) • Host:{' '}
                      {req.ride?.host?.name}{' '}
                      {req.ride?.host && <VerifiedBadge isVerified={req.ride.host.isVerified} />}
                    </p>
                    {req.ride?.fareSplit && (
                      <p className="text-xs text-slate-600">{req.ride.fareSplit.fareExplanation}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {hasSeatOffer && (
                      <Button
                        variant="emerald"
                        size="sm"
                        loading={busyId === req.id}
                        onClick={() => handleClaim(req.id)}
                      >
                        Claim Released Seat
                      </Button>
                    )}
                    {req.groupId && (
                      <Link
                        href={`/groups/${req.groupId}`}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                      >
                        Open Ride Group
                      </Link>
                    )}
                    {['pending', 'waitlisted', 'approved'].includes(req.status) &&
                      req.ride?.status !== 'completed' &&
                      req.ride?.status !== 'cancelled' && (
                        <Button
                          variant="outline"
                          size="sm"
                          loading={busyId === req.id}
                          onClick={() => handleCancel(req.id)}
                        >
                          Cancel
                        </Button>
                      )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
