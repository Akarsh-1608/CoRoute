'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpDown, Clock, Route } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';
import { useAuth } from '@/components/layout/AuthProvider.jsx';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card.jsx';
import { Input, Select, Textarea } from '@/components/ui/Input.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { LocationAutocomplete } from '@/components/locations/LocationAutocomplete.jsx';
import { LeafletMap } from '@/components/maps/LeafletMap.jsx';
import { calculateDistanceKm, estimateTravelDuration } from '@/lib/geo.js';

export default function CreateRidePage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();

  const [pickupQuery, setPickupQuery] = useState('');
  const [selectedPickup, setSelectedPickup] = useState(null);
  const [destQuery, setDestQuery] = useState('');
  const [selectedDestination, setSelectedDestination] = useState(null);
  const [destResolution, setDestResolution] = useState(null);
  const [locationErrors, setLocationErrors] = useState({ pickup: '', destination: '' });
  const [departureDate, setDepartureDate] = useState('');
  const [departureTime, setDepartureTime] = useState('14:00');
  const [windowMinutesBefore, setWindowMinutesBefore] = useState(30);
  const [windowMinutesAfter, setWindowMinutesAfter] = useState(30);
  const [totalSeats, setTotalSeats] = useState(3);
  const [totalEstimatedFare, setTotalEstimatedFare] = useState(900);
  const [makeModel, setMakeModel] = useState('');
  const [color, setColor] = useState('');
  const [plateMasked, setPlateMasked] = useState('');
  const [vehicleType, setVehicleType] = useState('cab');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    setDepartureDate(tomorrow);
  }, []);

  if (authLoading) return <div className="p-8 text-sm text-slate-500">Loading...</div>;

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center space-y-4">
        <h1 className="text-xl font-bold text-slate-900">Sign in to publish a ride</h1>
        <Link
          href="/login"
          className="inline-block rounded-lg bg-sky-600 px-5 py-2.5 text-sm font-medium text-white"
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (!user.isVerified) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center space-y-4">
        <h1 className="text-xl font-bold text-slate-900">College Email Verification Required</h1>
        <p className="text-sm text-slate-600">
          Only verified students can publish campus rides.
        </p>
        <Link
          href="/verify-email"
          className="inline-block rounded-lg bg-amber-600 px-5 py-2.5 text-sm font-medium text-white"
        >
          Verify College Email
        </Link>
      </div>
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const nextErrors = { pickup: '', destination: '' };
    if (!selectedPickup?.id) {
      nextErrors.pickup = 'Please search and select a departure location from the suggestions.';
    }
    if (!selectedDestination?.id) {
      nextErrors.destination = 'Please search and select a destination location from the suggestions.';
    }
    if (nextErrors.pickup || nextErrors.destination) {
      setLocationErrors(nextErrors);
      toast({
        title: 'Select valid locations',
        message: 'Choose both a departure location and a destination from the suggestions.',
        type: 'error',
      });
      return;
    }

    setLocationErrors({ pickup: '', destination: '' });
    setSubmitting(true);
    try {
      const data = await apiFetch('/api/rides', {
        method: 'POST',
        body: JSON.stringify({
          pickupLandmarkId: selectedPickup.id,
          destinationLandmarkId: selectedDestination.id,
          departureDate,
          departureTime,
          windowMinutesBefore: Number(windowMinutesBefore),
          windowMinutesAfter: Number(windowMinutesAfter),
          totalSeats: Number(totalSeats),
          totalEstimatedFare: Number(totalEstimatedFare),
          vehicleInfo: { makeModel, color, plateMasked, vehicleType },
          notes,
        }),
      });
      toast({ title: 'Ride published!', message: 'Students can now discover and request seats.', type: 'success' });
      router.push(`/rides/${data.ride.id}`);
    } catch (err) {
      toast({ title: 'Could not publish ride', message: err.message, type: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  const estFullSplit =
    Math.round((Number(totalEstimatedFare || 0) / (Number(totalSeats || 1) + 1)) * 100) / 100;

  const routeDistanceKm =
    selectedPickup && selectedDestination
      ? calculateDistanceKm(
          selectedPickup.latitude,
          selectedPickup.longitude,
          selectedDestination.latitude,
          selectedDestination.longitude
        )
      : null;
  const travelDuration = estimateTravelDuration(routeDistanceKm);

  function handleSwap() {
    const p = selectedPickup;
    const pq = pickupQuery;
    setSelectedPickup(selectedDestination);
    setPickupQuery(destQuery);
    setSelectedDestination(p);
    setDestQuery(pq);
    setDestResolution(null);
    setLocationErrors({ pickup: '', destination: '' });
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-xl">Publish a Ride</CardTitle>
            <p className="mt-1 text-sm text-slate-500">
              Search any campus point, hostel, station, airport, city, or street address for departure and destination.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={handleSwap}>
            <ArrowUpDown className="h-3.5 w-3.5" />
            Swap Locations
          </Button>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <LocationAutocomplete
                  mode="pickup"
                  required
                  label="Departure / Pickup Location"
                  placeholder="Campus gate, hostel, street address, or landmark..."
                  value={selectedPickup}
                  query={pickupQuery}
                  onQueryChange={(txt) => {
                    setPickupQuery(txt);
                    if (locationErrors.pickup) {
                      setLocationErrors((prev) => ({ ...prev, pickup: '' }));
                    }
                  }}
                  onSelect={(item) => {
                    setSelectedPickup(item);
                    setLocationErrors((prev) => ({ ...prev, pickup: '' }));
                  }}
                  onClear={() => setSelectedPickup(null)}
                  error={locationErrors.pickup}
                  helperText={
                    selectedPickup
                      ? `${selectedPickup.address} (${selectedPickup.latitude.toFixed(4)}, ${selectedPickup.longitude.toFixed(4)})`
                      : 'Enter a campus pickup, hostel, street address, or transit hub.'
                  }
                />
              </div>

              <div>
                <LocationAutocomplete
                  mode="destination"
                  required
                  label="Destination Location"
                  placeholder="Airport, railway station, city, or street address..."
                  value={selectedDestination}
                  query={destQuery}
                  onQueryChange={(txt) => {
                    setDestQuery(txt);
                    if (locationErrors.destination) {
                      setLocationErrors((prev) => ({ ...prev, destination: '' }));
                    }
                  }}
                  onSelect={(item) => {
                    setSelectedDestination(item);
                    setDestResolution(null);
                    setLocationErrors((prev) => ({ ...prev, destination: '' }));
                  }}
                  onClear={() => {
                    setSelectedDestination(null);
                    setDestResolution(null);
                  }}
                  onResolveResult={(res) => setDestResolution(res)}
                  error={locationErrors.destination}
                  helperText={
                    selectedDestination
                      ? `${selectedDestination.address} (${selectedDestination.latitude.toFixed(4)}, ${selectedDestination.longitude.toFixed(4)})`
                      : 'Supports Google Places, saved landmarks, aliases, and AI matching.'
                  }
                />
              </div>
            </div>

            {(selectedPickup || selectedDestination) && (
              <div className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3">
                {routeDistanceKm !== null && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                      <Route className="h-3.5 w-3.5 text-blue-600" />
                      {selectedPickup.name} → {selectedDestination.name}
                    </span>
                    <span className="inline-flex items-center gap-3 font-semibold text-blue-700 tabular-nums">
                      <span>{routeDistanceKm} km</span>
                      {travelDuration && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {travelDuration.label} est.
                        </span>
                      )}
                    </span>
                  </div>
                )}
                <LeafletMap
                  pickup={selectedPickup}
                  destination={selectedDestination}
                  heightClass="h-48"
                />
              </div>
            )}

            {destResolution?.needsConfirmation &&
              !selectedDestination &&
              destResolution.candidates?.length > 0 && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-sky-900">
                    Confirm your intended destination landmark:
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {destResolution.candidates.map((cand) => (
                      <button
                        key={cand.landmarkId}
                        type="button"
                        onClick={() => {
                          setSelectedDestination({
                            id: cand.landmarkId,
                            name: cand.name,
                            address: cand.address || cand.description || '',
                            latitude: Number(cand.latitude),
                            longitude: Number(cand.longitude),
                          });
                          setDestQuery(cand.name);
                          setDestResolution(null);
                          setLocationErrors((prev) => ({ ...prev, destination: '' }));
                        }}
                        className="rounded-lg border border-slate-200 bg-white p-2.5 text-left hover:border-sky-500 cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                          <span>{cand.name}</span>
                          <span className="text-sky-700">{Math.round(cand.confidence * 100)}%</span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {cand.address || cand.reason}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Departure Date"
                type="date"
                required
                value={departureDate}
                onChange={(e) => setDepartureDate(e.target.value)}
              />
              <Input
                label="Departure Time"
                type="time"
                required
                value={departureTime}
                onChange={(e) => setDepartureTime(e.target.value)}
              />
              <Input
                label="Flex Before (min)"
                type="number"
                min="0"
                max="180"
                value={windowMinutesBefore}
                onChange={(e) => setWindowMinutesBefore(e.target.value)}
              />
              <Input
                label="Flex After (min)"
                type="number"
                min="0"
                max="180"
                value={windowMinutesAfter}
                onChange={(e) => setWindowMinutesAfter(e.target.value)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Available Passenger Seats"
                type="number"
                min="1"
                max="8"
                required
                value={totalSeats}
                onChange={(e) => setTotalSeats(e.target.value)}
              />
              <Input
                label="Total Estimated Ride Fare (₹)"
                type="number"
                min="0"
                required
                value={totalEstimatedFare}
                onChange={(e) => setTotalEstimatedFare(e.target.value)}
                hint={`If all ${totalSeats} seats fill (${Number(totalSeats) + 1} riders incl. host): ~₹${estFullSplit}/person (estimated split)`}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Select
                label="Vehicle Type"
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value)}
              >
                <option value="cab">Shared Cab</option>
                <option value="sedan">Sedan</option>
                <option value="hatchback">Hatchback</option>
                <option value="suv">SUV</option>
                <option value="auto">Auto</option>
              </Select>
              <Input
                label="Make / Model"
                placeholder="e.g. Swift Dzire"
                value={makeModel}
                onChange={(e) => setMakeModel(e.target.value)}
              />
              <Input
                label="Color"
                placeholder="White"
                value={color}
                onChange={(e) => setColor(e.target.value)}
              />
              <Input
                label="Plate (Masked)"
                placeholder="WB-02-XX-1234"
                value={plateMasked}
                onChange={(e) => setPlateMasked(e.target.value)}
              />
            </div>

            <Textarea
              label="Notes for Co-Riders (Optional)"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Luggage allowance, meeting gate details, terminal info..."
            />

            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => router.back()}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting}>
                Publish Ride
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
