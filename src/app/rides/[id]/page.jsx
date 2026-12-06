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
  const { user } = useAuth();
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

  if (loading) return <div className="p-8 text-sm text-slate-500">Loading ride details...</div>;
  if (!ride) return <div className="p-8 text-sm text-slate-500">Ride not found.</div>;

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
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-sm text-sky-700 font-medium">
            <MapPin className="h-4 w-4" />
            <span>{ride.pickupLandmarkId?.name}</span>
            <span>→</span>
            <span>{destName}</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">
            Ride to {destName}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <Badge tone={ride.status === 'open' ? 'emerald' : ride.status === 'full' ? 'amber' : 'slate'}>
            {ride.status.toUpperCase()}
          </Badge>
          {isHost && (
            <Link
              href={`/rides/${id}/edit`}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Edit Ride
            </Link>
          )}
          {user && !isHost && (
            <Button variant="ghost" size="sm" onClick={() => setReportOpen(true)}>
              <Flag className="h-4 w-4 text-rose-500" />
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
            <CardContent className="space-y-3">
              <LeafletMap
                pickup={ride.pickupLandmarkId}
                destination={destMapTarget}
                heightClass="h-72"
              />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 pt-2 text-sm">
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Calendar className="h-3.5 w-3.5" /> Date
                  </div>
                  <div className="mt-0.5 font-semibold tabular-nums">{ride.departureDate}</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Clock className="h-3.5 w-3.5" /> Departure Window
                  </div>
                  <div className="mt-0.5 font-semibold tabular-nums">
                    {ride.departureTime} (±30m)
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Users className="h-3.5 w-3.5" /> Capacity
                  </div>
                  <div className="mt-0.5 font-semibold tabular-nums">
                    {ride.availableSeats} / {ride.totalSeats} seats open
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500">
                    <Route className="h-3.5 w-3.5 text-blue-600" /> Distance &amp; Est. Time
                  </div>
                  <div className="mt-0.5 font-semibold tabular-nums">
                    {routeDistanceKm !== null
                      ? `${routeDistanceKm} km${travelDuration ? ` (${travelDuration.label})` : ''}`
                      : 'Coordinates set'}
                  </div>
                </div>
              </div>
              {ride.notes && (
                <div className="rounded-lg border border-slate-200 p-3 text-sm text-slate-700">
                  <strong className="block text-xs uppercase tracking-wider text-slate-500 mb-1">
                    Host Notes
                  </strong>
                  {ride.notes}
                </div>
              )}
              {ride.vehicleInfo?.makeModel && (
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Car className="h-4 w-4 text-slate-400" />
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
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Total Estimated Ride Fare</span>
                <span className="font-semibold">{ride.currentFareSplit?.formattedTotal}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Current Confirmed Riders</span>
                <span className="font-semibold">{ride.confirmedRiderCount}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2">
                <span className="text-slate-700 font-medium">Estimated Per Person (if you join)</span>
                <span className="text-base font-bold text-sky-700">
                  {ride.estimatedFareWithYou?.formattedPerPerson}
                </span>
              </div>
              <p className="text-xs text-slate-500 pt-1">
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
                  <p className="font-semibold text-slate-900">{ride.host?.name}</p>
                  <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-0.5 text-amber-600 font-medium">
                      <Star className="h-3.5 w-3.5 fill-amber-400" />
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
                  <p className="text-sm text-emerald-700 font-medium">
                    You are a confirmed member of this ride group!
                  </p>
                  <Link
                    href={`/groups/${ride.groupId}`}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
                  >
                    <MessageSquare className="h-4 w-4" />
                    Open Ride Group &amp; Chat
                  </Link>
                </div>
              ) : ride.myRequest ? (
                <div className="space-y-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm">
                  <p className="font-semibold text-sky-900 capitalize">
                    Request Status: {ride.myRequest.status}
                    {ride.myRequest.waitlistPosition ? ` (#${ride.myRequest.waitlistPosition})` : ''}
                  </p>
                  <Link href="/my-requests" className="text-xs font-medium text-sky-700 underline">
                    Manage in My Requests →
                  </Link>
                </div>
              ) : !user ? (
                <Button className="w-full" onClick={() => router.push('/login')}>
                  Sign in to Request Seat
                </Button>
              ) : !user.isVerified ? (
                <Button variant="outline" className="w-full" onClick={() => router.push('/verify-email')}>
                  Verify College Email First
                </Button>
              ) : ride.status === 'cancelled' || ride.status === 'completed' ? (
                <p className="text-sm text-slate-500">This ride is {ride.status}.</p>
              ) : (
                <form onSubmit={handleRequestSeat} className="space-y-3">
                  <Input
                    label="Seats Needed"
                    type="number"
                    min="1"
                    max={Math.max(1, ride.availableSeats || 2)}
                    value={seatsRequested}
                    onChange={(e) => setSeatsRequested(e.target.value)}
                  />
                  <Textarea
                    label="Intro Note to Host"
                    rows={2}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Flight/train time or luggage info..."
                  />
                  <Button type="submit" loading={requesting} className="w-full">
                    {ride.availableSeats > 0 ? 'Request Seat' : `Join Waitlist (${ride.waitlistCount} waiting)`}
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
