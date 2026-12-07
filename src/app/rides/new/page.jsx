'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Clock, Route } from 'lucide-react';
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
  const { user, loading: authLoading, refreshUser } = useAuth();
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

  if (authLoading) return <div className="mx-auto max-w-4xl px-4 py-12 text-[14px] text-muted-foreground">Loading...</div>;

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center space-y-4">
        <h1 className="text-[22px] font-medium tracking-[-0.4px] text-foreground">Sign in to publish a ride</h1>
        <p className="text-[14px] text-muted-foreground">Only signed-in verified users can publish campus departures.</p>
        <Link
          href="/login"
          className="inline-flex min-h-10 items-center rounded-xl bg-primary px-5 py-2 text-[14px] font-medium text-primary-foreground hover:bg-primary-hover transition-colors"
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (!user.isVerified) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center space-y-4">
        <h1 className="text-[22px] font-medium tracking-[-0.4px] text-foreground">Email verification required</h1>
        <p className="text-[14px] text-muted-foreground">
          Verify your email account to publish campus rides.
        </p>
        <Link
          href="/verify-email"
          className="inline-flex min-h-10 items-center rounded-xl bg-primary px-5 py-2 text-[14px] font-medium text-primary-foreground hover:bg-primary-hover transition-colors"
        >
          Verify email
        </Link>
      </div>
    );
  }

  async function handleMapPickDestination(lat, lng) {
    const coordName = `Pinned Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    setSelectedDestination({
      id: `pin:${lat.toFixed(5)},${lng.toFixed(5)}`,
      landmarkId: null,
      placeId: null,
      name: coordName,
      address: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      latitude: lat,
      longitude: lng,
      source: 'map_pin',
    });
    setDestQuery(coordName);
    setDestResolution(null);
    setLocationErrors((prev) => ({ ...prev, destination: '' }));

    try {
      const data = await apiFetch(
        `/api/places/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
      );
      if (data?.place) {
        const p = data.place;
        setSelectedDestination({
          id: p.placeId || `pin:${lat.toFixed(5)},${lng.toFixed(5)}`,
          landmarkId: null,
          placeId: p.placeId || null,
          name: p.name,
          address: p.address || '',
          latitude: Number(p.latitude),
          longitude: Number(p.longitude),
          source: p.source || 'osm_nominatim',
        });
        setDestQuery(p.name);
      }
    } catch {
      // Retain pinned coordinates on reverse lookup failure
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const destLandmarkId = selectedDestination?.landmarkId || null;
    const hasSelectedCoords =
      selectedDestination &&
      selectedDestination.latitude !== null &&
      selectedDestination.latitude !== undefined &&
      selectedDestination.longitude !== null &&
      selectedDestination.longitude !== undefined &&
      Number.isFinite(Number(selectedDestination.latitude)) &&
      Number.isFinite(Number(selectedDestination.longitude));

    const nextErrors = { pickup: '', destination: '' };
    if (!selectedPickup?.id) {
      nextErrors.pickup = 'Please select an approved campus pickup point from the list.';
    }

    let resolvedDest = selectedDestination;

    // If user typed destination text without choosing from suggestions or clicking map,
    // attempt geocoded lookup; never submit raw plain text without coordinates.
    if (!destLandmarkId && !hasSelectedCoords) {
      const trimmedDest = destQuery.trim();
      if (trimmedDest.length >= 2) {
        try {
          const autoRes = await apiFetch(
            `/api/places/autocomplete?mode=destination&q=${encodeURIComponent(trimmedDest)}`
          );
          const list = autoRes?.suggestions || [];
          if (!autoRes?.isAmbiguous && list.length === 1 && !list[0].needsDetails) {
            const top = list[0];
            resolvedDest = {
              id: top.landmarkId || top.id,
              landmarkId: top.landmarkId || null,
              placeId: top.placeId || top.googlePlaceId || null,
              name: top.name,
              address: top.address || '',
              latitude: Number(top.latitude),
              longitude: Number(top.longitude),
              source: top.source || 'osm_nominatim',
            };
            setSelectedDestination(resolvedDest);
            setDestQuery(top.name);
          } else if (list.length > 0) {
            setDestResolution({ needsConfirmation: true, candidates: list });
            toast({
              title: 'Select a specific location',
              message: 'Multiple matching places were found. Choose one below or click the map.',
              type: 'info',
            });
            return;
          } else {
            nextErrors.destination =
              'Please select a real destination from suggestions or click on the map to resolve coordinates.';
          }
        } catch {
          nextErrors.destination =
            'Please select a real destination from suggestions or click on the map to resolve coordinates.';
        }
      } else {
        nextErrors.destination =
          'Please select a destination from geocoded suggestions or click on the map.';
      }
    }

    const finalLandmarkId = resolvedDest?.landmarkId || null;
    const finalHasCoords =
      resolvedDest &&
      resolvedDest.latitude !== null &&
      resolvedDest.latitude !== undefined &&
      resolvedDest.longitude !== null &&
      resolvedDest.longitude !== undefined &&
      Number.isFinite(Number(resolvedDest.latitude)) &&
      Number.isFinite(Number(resolvedDest.longitude));

    if (!finalLandmarkId && !finalHasCoords && !nextErrors.destination) {
      nextErrors.destination =
        'Destination must be resolved to geographic coordinates before publishing.';
    }

    if (nextErrors.pickup || nextErrors.destination) {
      setLocationErrors(nextErrors);
      toast({
        title: 'Select valid locations',
        message: nextErrors.destination || nextErrors.pickup,
        type: 'error',
      });
      return;
    }

    setLocationErrors({ pickup: '', destination: '' });
    setSubmitting(true);
    try {
      const payload = {
        pickupLandmarkId: selectedPickup.id,
        ...(finalLandmarkId
          ? { destinationLandmarkId: finalLandmarkId }
          : {
              destinationName: resolvedDest.name,
              destinationAddress: resolvedDest.address || '',
              destinationLatitude: Number(resolvedDest.latitude),
              destinationLongitude: Number(resolvedDest.longitude),
              ...(resolvedDest.placeId ? { destinationPlaceId: resolvedDest.placeId } : {}),
              ...(resolvedDest.source ? { destinationSource: resolvedDest.source } : {}),
              destinationCoordinates: {
                latitude: Number(resolvedDest.latitude),
                longitude: Number(resolvedDest.longitude),
              },
            }),
        departureDate,
        departureTime,
        windowMinutesBefore: Number(windowMinutesBefore),
        windowMinutesAfter: Number(windowMinutesAfter),
        totalSeats: Number(totalSeats),
        totalEstimatedFare: Number(totalEstimatedFare),
        vehicleInfo: { makeModel, color, plateMasked, vehicleType },
        notes,
      };

      const data = await apiFetch('/api/rides', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      toast({ title: 'Ride published!', message: 'Students can now discover and request seats.', type: 'success' });
      router.push(`/rides/${data.ride.id}`);
    } catch (err) {
      if (err.code === 'VERIFICATION_REQUIRED') {
        refreshUser();
      }
      toast({ title: 'Could not publish ride', message: err.message, type: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  const estFullSplit =
    Math.round((Number(totalEstimatedFare || 0) / (Number(totalSeats || 1) + 1)) * 100) / 100;

  const hasPickupCoords =
    Number.isFinite(Number(selectedPickup?.latitude)) &&
    Number.isFinite(Number(selectedPickup?.longitude));
  const hasDestCoords =
    selectedDestination &&
    selectedDestination.latitude !== null &&
    selectedDestination.longitude !== null &&
    Number.isFinite(Number(selectedDestination.latitude)) &&
    Number.isFinite(Number(selectedDestination.longitude));

  const routeDistanceKm =
    hasPickupCoords && hasDestCoords
      ? calculateDistanceKm(
          Number(selectedPickup.latitude),
          Number(selectedPickup.longitude),
          Number(selectedDestination.latitude),
          Number(selectedDestination.longitude)
        )
      : null;
  const travelDuration = estimateTravelDuration(routeDistanceKm);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[12px] font-medium uppercase tracking-[0.4px] text-muted-foreground">
              New Departure
            </p>
            <CardTitle className="mt-1 text-[22px] tracking-[-0.4px]">Publish a ride</CardTitle>
            <p className="mt-1 text-[14px] text-muted-foreground">
              Select an approved campus pickup point and search or click any real destination on the map.
            </p>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <LocationAutocomplete
                  mode="pickup"
                  required
                  label="Campus Pickup Point (Approved Only)"
                  placeholder="Select an approved campus pickup point..."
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
                    hasPickupCoords
                      ? `${selectedPickup.address || 'Campus Pickup'} (${Number(selectedPickup.latitude).toFixed(4)}, ${Number(selectedPickup.longitude).toFixed(4)})`
                      : 'Pickup must be chosen from admin-approved campus pickup points.'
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
                    hasDestCoords
                      ? `${selectedDestination.address || 'Destination'} (${Number(selectedDestination.latitude).toFixed(4)}, ${Number(selectedDestination.longitude).toFixed(4)})`
                      : 'Search any city, station, airport, or landmark — or click on the map below to pin destination coordinates.'
                  }
                />
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border border-border bg-surface-secondary p-3">
              {routeDistanceKm !== null && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[12px]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    <Route className="h-3.5 w-3.5 text-primary" />
                    {selectedPickup?.name} → {selectedDestination?.name}
                  </span>
                  <span className="inline-flex items-center gap-3 font-medium text-foreground tabular-nums">
                    <span>{routeDistanceKm} km</span>
                    {travelDuration && (
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <Clock className="h-3.5 w-3.5" />
                        {travelDuration.label} est.
                      </span>
                    )}
                  </span>
                </div>
              )}
              <LeafletMap
                pickup={hasPickupCoords ? selectedPickup : null}
                destination={hasDestCoords ? selectedDestination : null}
                interactiveDestination
                onMapSelectDestination={handleMapPickDestination}
                heightClass="h-56"
              />
            </div>

            {destResolution?.needsConfirmation &&
              !selectedDestination &&
              destResolution.candidates?.length > 0 && (
                <div className="rounded-xl border border-border bg-surface-secondary p-3.5 space-y-2">
                  <p className="text-[12px] font-medium text-foreground">
                    Multiple destinations matched — select the exact place:
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {destResolution.candidates.map((cand, idx) => (
                      <button
                        key={cand.landmarkId || cand.placeId || cand.googlePlaceId || `${cand.name}-${idx}`}
                        type="button"
                        onClick={async () => {
                          if (cand.needsDetails && cand.googlePlaceId) {
                            try {
                              const res = await apiFetch('/api/places/select', {
                                method: 'POST',
                                body: JSON.stringify({ googlePlaceId: cand.googlePlaceId }),
                              });
                              const saved = res.place;
                              setSelectedDestination({
                                id: saved.id,
                                landmarkId: saved.landmarkId || saved.id,
                                placeId: saved.googlePlaceId || null,
                                name: saved.name,
                                address: saved.address || '',
                                latitude: Number(saved.latitude),
                                longitude: Number(saved.longitude),
                                source: saved.source || 'google_places',
                              });
                              setDestQuery(saved.name);
                              setDestResolution(null);
                              setLocationErrors((prev) => ({ ...prev, destination: '' }));
                            } catch (err) {
                              toast({ title: 'Could not load place details', message: err.message, type: 'error' });
                            }
                            return;
                          }
                          setSelectedDestination({
                            id: cand.landmarkId || cand.id || cand.placeId || null,
                            landmarkId: cand.landmarkId ? String(cand.landmarkId) : null,
                            placeId: cand.placeId || cand.googlePlaceId || null,
                            name: cand.name,
                            address: cand.address || cand.description || '',
                            latitude: Number(cand.latitude),
                            longitude: Number(cand.longitude),
                            source: cand.source || 'osm_nominatim',
                          });
                          setDestQuery(cand.name);
                          setDestResolution(null);
                          setLocationErrors((prev) => ({ ...prev, destination: '' }));
                        }}
                        className="min-w-0 rounded-lg border border-border bg-surface p-2.5 text-left transition-colors hover:border-primary hover:bg-surface-elevated cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[13px] font-medium text-foreground">
                          <span className="break-words">{cand.name}</span>
                          {cand.confidence ? (
                            <span className="text-[11px] text-primary shrink-0">{Math.round(cand.confidence * 100)}%</span>
                          ) : (
                            <span className="text-[11px] text-success shrink-0">Geocoded</span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-muted-foreground break-words">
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

            <div className="flex flex-wrap justify-end gap-3 pt-2">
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
