'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Calendar,
  Car,
  Clock,
  Flag,
  MapPin,
  Route,
  Star,
  Users,
  MessageSquare,
} from 'lucide-react';
import { calculateDistanceKm, estimateTravelDuration } from '@/lib/geo.js';
import { apiFetch } from '@/lib/apiClient.js';
import { useAuth } from '@/components/layout/AuthProvider.jsx';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card.jsx';
import { Badge, VerifiedBadge } from '@/components/ui/Badge.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Input, Select, Textarea } from '@/components/ui/Input.jsx';
import { Modal } from '@/components/ui/Modal.jsx';
import { LeafletMap } from '@/components/maps/LeafletMap.jsx';

export default function RideDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();

  const [ride, setRide] = useState(null);
  const [loading, setLoading] = useState(true);
  const [seatsRequested, setSeatsRequested] = useState(1);
  const [message, setMessage] = useState('');
  const [requesting, setRequesting] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('misleading_info');
  const [reportDesc, setReportDesc] = useState('');
  const [reporting, setReporting] = useState(false);

  const loadRide = useCallback(async () => {
    try {
      const data = await apiFetch(`/api/rides/${id}`);
      setRide(data.ride);
    } catch (err) {
      toast({ title: 'Could not load ride', message: err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    loadRide();
  }, [loadRide]);

  async function handleRequestSeat(e) {
    e.preventDefault();
    setRequesting(true);
    try {
      await apiFetch(`/api/rides/${id}/requests`, {
        method: 'POST',
        body: JSON.stringify({
          seatsRequested: Number(seatsRequested),
          message,
          joinWaitlistIfFull: true,
        }),
      });
      toast({
        title: ride.availableSeats > 0 ? 'Seat request sent!' : 'Added to waitlist!',
        message: 'You will be notified once the host responds.',
        type: 'success',
      });
      await loadRide();
    } catch (err) {
      if (err.code === 'VERIFICATION_REQUIRED') {
        refreshUser();
      }
      toast({ title: 'Request failed', message: err.message, type: 'error' });
    } finally {
      setRequesting(false);
    }
  }

  async function handleSubmitReport() {
    setReporting(true);
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'ride',
          targetRideId: id,
          targetUserId: ride?.host?.id,
          reasonCategory: reportReason,
          description: reportDesc,
        }),
      });
      toast({ title: 'Report submitted', message: 'Moderators will review this ride.', type: 'success' });
      setReportOpen(false);
      setReportDesc('');
    } catch (err) {
      toast({ title: 'Report failed', message: err.message, type: 'error' });
    } finally {
      setReporting(false);
    }
  }

  if (loading) return <div className="mx-auto max-w-5xl px-4 py-12 text-[14px] text-muted-foreground">Loading ride details...</div>;
  if (!ride) return <div className="mx-auto max-w-5xl px-4 py-12 text-[14px] text-muted-foreground">Ride not found.</div>;

  const isHost = user && String(user.id) === String(ride.host?.id);
  const destName = ride.destinationName || ride.destinationLandmarkId?.name || 'Destination';
  const destLat =
    ride.destinationLatitude ??
    ride.destinationLandmarkId?.latitude ??
    ride.destinationCoordinates?.latitude ??
    null;
  const destLng =
    ride.destinationLongitude ??
    ride.destinationLandmarkId?.longitude ??
    ride.destinationCoordinates?.longitude ??
    null;
  const destMapTarget =
    destLat !== null &&
    destLat !== undefined &&
    destLng !== null &&
    destLng !== undefined &&
    Number.isFinite(Number(destLat)) &&
    Number.isFinite(Number(destLng))
      ? {
          name: destName,
          latitude: Number(destLat),
          longitude: Number(destLng),
          address: ride.destinationAddress || ride.destinationLandmarkId?.address || '',
        }
      : ride.destinationLandmarkId || null;
  const routeDistanceKm = calculateDistanceKm(
    ride.pickupLandmarkId?.latitude,
    ride.pickupLandmarkId?.longitude,
    destMapTarget?.latitude,
    destMapTarget?.longitude
  );
  const travelDuration = estimateTravelDuration(routeDistanceKm);

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 space-y-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-foreground">
            <MapPin className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="break-words">{ride.pickupLandmarkId?.name}</span>
            <span className="text-muted">→</span>
            <span className="text-success break-words">{destName}</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-[-0.5px] text-foreground sm:text-[28px] break-words">
            Ride to {destName}
          </h1>
          {ride.destinationAddress && (
            <p className="text-[13px] text-muted-foreground break-words">{ride.destinationAddress}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={ride.status === 'open' ? 'emerald' : ride.status === 'full' ? 'amber' : 'slate'}>
            {ride.status.toUpperCase()}
          </Badge>
          {isHost && (
            <Link
              href={`/rides/${id}/edit`}
              className="inline-flex min-h-9 items-center rounded-xl border border-border bg-surface px-3 py-1.5 text-[13px] font-medium text-foreground hover:border-border-strong hover:bg-surface-secondary transition-colors"
            >
              Edit ride
            </Link>
          )}
          {user && !isHost && (
            <Button variant="ghost" size="sm" onClick={() => setReportOpen(true)}>
              <Flag className="h-3.5 w-3.5 text-destructive" />
              Report
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Route &amp; Pickup Map</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <LeafletMap
                pickup={ride.pickupLandmarkId}
                destination={destMapTarget}
                heightClass="h-72"
              />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 pt-1 text-[13px]">
                <div className="rounded-xl border border-border bg-surface-secondary p-3">
                  <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    <Calendar className="h-3.5 w-3.5 text-muted" /> Date
                  </div>
                  <div className="mt-1 font-medium text-foreground tabular-nums">{ride.departureDate}</div>
                </div>
                <div className="rounded-xl border border-border bg-surface-secondary p-3">
                  <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    <Clock className="h-3.5 w-3.5 text-muted" /> Departure Window
                  </div>
                  <div className="mt-1 font-medium text-foreground tabular-nums">
                    {ride.departureTime} (±30m)
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-surface-secondary p-3">
                  <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    <Users className="h-3.5 w-3.5 text-muted" /> Capacity
                  </div>
                  <div className="mt-1 font-medium text-foreground tabular-nums">
                    {ride.availableSeats} / {ride.totalSeats} seats open
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-surface-secondary p-3">
                  <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    <Route className="h-3.5 w-3.5 text-primary" /> Distance &amp; Est.
                  </div>
                  <div className="mt-1 font-medium text-foreground tabular-nums">
                    {routeDistanceKm !== null
                      ? `${routeDistanceKm} km${travelDuration ? ` (${travelDuration.label})` : ''}`
                      : 'Coordinates saved'}
                  </div>
                </div>
              </div>
              {ride.notes && (
                <div className="rounded-xl border border-border bg-surface-secondary p-3.5 text-[13px] text-foreground">
                  <strong className="block text-[11px] font-medium uppercase tracking-[0.4px] text-muted-foreground mb-1">
                    Host notes
                  </strong>
                  {ride.notes}
                </div>
              )}
              {ride.vehicleInfo?.makeModel && (
                <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
                  <Car className="h-4 w-4 text-muted" />
                  <span>
                    {ride.vehicleInfo.color} {ride.vehicleInfo.makeModel} ({ride.vehicleInfo.vehicleType})
                    {ride.vehicleInfo.plateMasked ? ` • ${ride.vehicleInfo.plateMasked}` : ''}
                  </span>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Fare Split Estimate</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-[14px]">
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-muted-foreground">Total estimated ride fare</span>
                <span className="font-medium text-foreground tabular-nums">{ride.currentFareSplit?.formattedTotal}</span>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <span className="text-muted-foreground">Current confirmed riders</span>
                <span className="font-medium text-foreground tabular-nums">{ride.confirmedRiderCount}</span>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border pt-2.5">
                <span className="text-foreground font-medium">Estimated per person (if you join)</span>
                <span className="text-[18px] font-semibold text-primary tabular-nums">
                  {ride.estimatedFareWithYou?.formattedPerPerson}
                </span>
              </div>
              <p className="text-[12px] text-muted-foreground pt-1">
                {ride.currentFareSplit?.fareExplanation}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Ride Host</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-foreground">{ride.host?.name}</p>
                  <div className="mt-1 flex items-center gap-2 text-[12px] text-muted-foreground">
                    <span className="inline-flex items-center gap-0.5 text-foreground font-medium">
                      <Star className="h-3.5 w-3.5 fill-warning text-warning" />
                      {ride.host?.ratingCount > 0 ? Number(ride.host.ratingAverage).toFixed(1) : 'New'}
                    </span>
                    <span>• {ride.host?.completedRidesCount || 0} completed</span>
                  </div>
                </div>
                <VerifiedBadge isVerified={ride.host?.isVerified} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Join This Ride</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {ride.groupId ? (
                <div className="space-y-3">
                  <p className="text-[13px] text-success font-medium">
                    You are a confirmed member of this ride group.
                  </p>
                  <Link
                    href={`/groups/${ride.groupId}`}
                    className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-success px-4 py-2 text-[14px] font-medium text-success-foreground transition-opacity hover:opacity-90"
                  >
                    <MessageSquare className="h-4 w-4" />
                    Open ride group &amp; chat
                  </Link>
                </div>
              ) : ride.myRequest ? (
                <div className="space-y-2 rounded-xl border border-border bg-surface-secondary p-3.5 text-[13px]">
                  <p className="font-medium text-foreground capitalize">
                    Request status: {ride.myRequest.status}
                    {ride.myRequest.waitlistPosition ? ` (#${ride.myRequest.waitlistPosition})` : ''}
                  </p>
                  <Link href="/my-requests" className="text-[12px] font-medium text-primary hover:underline">
                    Manage in My Requests →
                  </Link>
                </div>
              ) : !user ? (
                <Button className="w-full" onClick={() => router.push('/login')}>
                  Sign in to request seat
                </Button>
              ) : !user.isVerified ? (
                <Button variant="secondary" className="w-full" onClick={() => router.push('/verify-email')}>
                  Verify email first
                </Button>
              ) : ride.status === 'cancelled' || ride.status === 'completed' ? (
                <p className="text-[13px] text-muted-foreground">This ride is {ride.status}.</p>
              ) : (
                <form onSubmit={handleRequestSeat} className="space-y-3">
                  <Input
                    label="Seats needed"
                    type="number"
                    min="1"
                    max={Math.max(1, ride.availableSeats || 2)}
                    value={seatsRequested}
                    onChange={(e) => setSeatsRequested(e.target.value)}
                  />
                  <Textarea
                    label="Intro note to host"
                    rows={2}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Flight/train time or luggage info..."
                  />
                  <Button type="submit" loading={requesting} className="w-full">
                    {ride.availableSeats > 0 ? 'Request seat' : `Join waitlist (${ride.waitlistCount} waiting)`}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Modal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Report Ride"
        footer={
          <>
            <Button variant="outline" onClick={() => setReportOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={reporting} onClick={handleSubmitReport}>
              Submit Report
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Select
            label="Reason"
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
          >
            <option value="misleading_info">Misleading ride details</option>
            <option value="safety">Safety concern</option>
            <option value="harassment">Harassment</option>
            <option value="spam">Spam</option>
            <option value="other">Other</option>
          </Select>
          <Textarea
            label="Details"
            rows={3}
            value={reportDesc}
            onChange={(e) => setReportDesc(e.target.value)}
            placeholder="Describe the issue (minimum 10 characters)..."
          />
        </div>
      </Modal>
    </div>
  );
}
