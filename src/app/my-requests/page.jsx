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
      await apiFetch(`/api/requests/${requestId}/claim`, { method: 'POST' });
      toast({ title: 'Seat claimed', message: 'You are now confirmed in the ride group.', type: 'success' });
      await loadRequests();
    } catch (err) {
      toast({ title: 'Could not claim seat', message: err.message, type: 'error' });
    } finally {
      setBusyId('');
    }
  }

  if (authLoading || loading) return <div className="mx-auto max-w-[1280px] px-4 py-12 text-[14px] text-muted-foreground">Loading requests...</div>;
  if (!user) return <div className="mx-auto max-w-[1280px] px-4 py-12 text-[14px] text-muted-foreground">Sign in to view your seat requests.</div>;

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
        <p className="text-[12px] font-medium uppercase tracking-[0.4px] text-muted-foreground">Passenger Queue</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-[-0.5px] text-foreground sm:text-[28px] break-words">
          My seat requests &amp; bookings
        </h1>
        <p className="mt-1 text-[14px] text-muted-foreground">
          Track approvals, waitlist queue positions, and open confirmed ride group chats.
        </p>
      </div>

      {requests.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No requests yet"
          description="Search for compatible campus rides and request a seat."
          action={
            <Link
              href="/rides/search"
              className="inline-flex min-h-10 items-center rounded-xl bg-primary px-4 py-2 text-[14px] font-medium text-primary-foreground hover:bg-primary-hover transition-colors"
            >
              Find rides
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
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[16px] font-medium text-foreground break-words">
                        {req.ride?.pickupLandmarkId?.name} → {req.ride?.destinationName || req.ride?.destinationLandmarkId?.name}
                      </span>
                      <Badge tone={toneMap[req.status] || 'slate'} className="capitalize">
                        {req.status}
                        {req.waitlistPosition ? ` #${req.waitlistPosition}` : ''}
                      </Badge>
                    </div>
                    <p className="text-[12px] text-muted-foreground tabular-nums">
                      {req.ride?.departureDate} at {req.ride?.departureTime} • {req.seatsRequested} seat(s) • Host:{' '}
                      <span className="text-foreground font-medium">{req.ride?.host?.name}</span>{' '}
                      {req.ride?.host && <VerifiedBadge isVerified={req.ride.host.isVerified} />}
                    </p>
                    {req.ride?.fareSplit && (
                      <p className="text-[12px] text-muted-foreground">{req.ride.fareSplit.fareExplanation}</p>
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
                        Claim released seat
                      </Button>
                    )}
                    {req.groupId && (
                      <Link
                        href={`/groups/${req.groupId}`}
                        className="inline-flex min-h-8 items-center rounded-lg bg-success px-3 py-1.5 text-[12px] font-medium text-success-foreground hover:opacity-90 transition-opacity"
                      >
                        Open ride group
                      </Link>
                    )}
                    {['pending', 'waitlisted', 'approved'].includes(req.status) &&
                      req.ride?.status !== 'completed' &&
                      req.ride?.status !== 'cancelled' && (
                        <Button
                          variant="secondary"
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
