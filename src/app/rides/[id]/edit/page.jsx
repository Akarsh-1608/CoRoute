'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/apiClient.js';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card.jsx';
import { Input, Textarea } from '@/components/ui/Input.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { LocationAutocomplete } from '@/components/locations/LocationAutocomplete.jsx';
import { LeafletMap } from '@/components/maps/LeafletMap.jsx';

export default function EditRidePage() {
  const { id } = useParams();
  const router = useRouter();
  const { toast } = useToast();

  const [pickupQuery, setPickupQuery] = useState('');
  const [selectedPickup, setSelectedPickup] = useState(null);
  const [destQuery, setDestQuery] = useState('');
  const [selectedDestination, setSelectedDestination] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch(`/api/rides/${id}`)
      .then((rideData) => {
        const r = rideData.ride;
        if (r.pickupLandmarkId) {
          setSelectedPickup({
            id: String(r.pickupLandmarkId._id || r.pickupLandmarkId.id),
            name: r.pickupLandmarkId.name,
            address: r.pickupLandmarkId.address || r.pickupLandmarkId.description || '',
            latitude: r.pickupLandmarkId.latitude,
            longitude: r.pickupLandmarkId.longitude,
          });
          setPickupQuery(r.pickupLandmarkId.name);
        }
        if (r.destinationLandmarkId) {
          setSelectedDestination({
            id: String(r.destinationLandmarkId._id || r.destinationLandmarkId.id),
            landmarkId: String(r.destinationLandmarkId._id || r.destinationLandmarkId.id),
            placeId: r.destinationPlaceId || r.destinationLandmarkId.googlePlaceId || null,
            name: r.destinationName || r.destinationLandmarkId.name,
            address: r.destinationAddress || r.destinationLandmarkId.address || r.destinationLandmarkId.description || '',
            latitude: r.destinationLatitude ?? r.destinationLandmarkId.latitude,
            longitude: r.destinationLongitude ?? r.destinationLandmarkId.longitude,
            source: r.destinationSource || 'landmark',
          });
          setDestQuery(r.destinationName || r.destinationLandmarkId.name);
        } else if (r.destinationName) {
          setSelectedDestination({
            id: r.destinationPlaceId || `saved:${id}`,
            landmarkId: null,
            placeId: r.destinationPlaceId || null,
            name: r.destinationName,
            address: r.destinationAddress || '',
            latitude: r.destinationLatitude ?? r.destinationCoordinates?.latitude ?? null,
            longitude: r.destinationLongitude ?? r.destinationCoordinates?.longitude ?? null,
            source: r.destinationSource || 'osm_nominatim',
          });
          setDestQuery(r.destinationName);
        }
        setForm({
          departureDate: r.departureDate,
          departureTime: r.departureTime,
          totalSeats: r.totalSeats,
          totalEstimatedFare: r.totalEstimatedFare,
          notes: r.notes || '',
        });
      })
      .catch((err) => toast({ title: 'Could not load ride', message: err.message, type: 'error' }));
  }, [id, toast]);

  if (!form) return <div className="mx-auto max-w-2xl px-4 py-12 text-[14px] text-muted-foreground">Loading ride editor...</div>;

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
      // Retain pinned coordinates
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    const destLandmarkId = selectedDestination?.landmarkId || null;
    const hasCoords =
      selectedDestination &&
      selectedDestination.latitude !== null &&
      selectedDestination.latitude !== undefined &&
      selectedDestination.longitude !== null &&
      selectedDestination.longitude !== undefined &&
      Number.isFinite(Number(selectedDestination.latitude)) &&
      Number.isFinite(Number(selectedDestination.longitude));

    if (!selectedPickup?.id || (!destLandmarkId && !(selectedDestination?.name && hasCoords))) {
      toast({
        title: 'Select valid locations',
        message: 'Choose an approved campus pickup point and pick a geocoded destination or map pin.',
        type: 'error',
      });
      return;
    }
    setSaving(true);
    try {
      await apiFetch(`/api/rides/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...form,
          pickupLandmarkId: selectedPickup.id,
          ...(destLandmarkId
            ? { destinationLandmarkId: destLandmarkId }
            : {
                destinationName: selectedDestination.name,
                destinationAddress: selectedDestination.address || '',
                destinationLatitude: Number(selectedDestination.latitude),
                destinationLongitude: Number(selectedDestination.longitude),
                ...(selectedDestination.placeId
                  ? { destinationPlaceId: selectedDestination.placeId }
                  : {}),
                ...(selectedDestination.source
                  ? { destinationSource: selectedDestination.source }
                  : {}),
                destinationCoordinates: {
                  latitude: Number(selectedDestination.latitude),
                  longitude: Number(selectedDestination.longitude),
                },
              }),
          totalSeats: Number(form.totalSeats),
          totalEstimatedFare: Number(form.totalEstimatedFare),
        }),
      });
      toast({ title: 'Ride updated', message: 'Confirmed members have been notified.', type: 'success' });
      router.push(`/rides/${id}`);
    } catch (err) {
      toast({ title: 'Update failed', message: err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <Card>
        <CardHeader>
          <CardTitle>Edit Ride Details</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <LocationAutocomplete
                mode="pickup"
                required
                label="Campus Pickup Point (Approved Only)"
                placeholder="Select approved campus pickup point..."
                value={selectedPickup}
                query={pickupQuery}
                onQueryChange={setPickupQuery}
                onSelect={setSelectedPickup}
                onClear={() => setSelectedPickup(null)}
              />
              <LocationAutocomplete
                mode="destination"
                required
                label="Destination Location"
                placeholder="Search destination place, station, or address..."
                value={selectedDestination}
                query={destQuery}
                onQueryChange={setDestQuery}
                onSelect={setSelectedDestination}
                onClear={() => setSelectedDestination(null)}
              />
            </div>

            <LeafletMap
              pickup={selectedPickup}
              destination={
                selectedDestination?.latitude != null && selectedDestination?.longitude != null
                  ? selectedDestination
                  : null
              }
              interactiveDestination
              onMapSelectDestination={handleMapPickDestination}
              heightClass="h-48"
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Departure Date"
                type="date"
                value={form.departureDate}
                onChange={(e) => setForm({ ...form, departureDate: e.target.value })}
              />
              <Input
                label="Departure Time"
                type="time"
                value={form.departureTime}
                onChange={(e) => setForm({ ...form, departureTime: e.target.value })}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Total Seats"
                type="number"
                min="1"
                max="8"
                value={form.totalSeats}
                onChange={(e) => setForm({ ...form, totalSeats: e.target.value })}
              />
              <Input
                label="Total Estimated Fare (₹)"
                type="number"
                min="0"
                value={form.totalEstimatedFare}
                onChange={(e) => setForm({ ...form, totalEstimatedFare: e.target.value })}
              />
            </div>

            <Textarea
              label="Notes"
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />

            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => router.back()}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Save Changes
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
