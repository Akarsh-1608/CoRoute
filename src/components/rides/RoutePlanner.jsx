'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  Compass,
  History,
  Map as MapIcon,
  Route,
  Search,
  SlidersHorizontal,
  Sparkles,
  Clock,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient.js';
import { useAuth } from '@/components/layout/AuthProvider.jsx';
import { useToast } from '@/components/ui/ToastProvider.jsx';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card.jsx';
import { Button } from '@/components/ui/Button.jsx';
import { Input, Select } from '@/components/ui/Input.jsx';
import { Badge } from '@/components/ui/Badge.jsx';
import { EmptyState, RideCardSkeleton } from '@/components/ui/EmptyState.jsx';
import { RideCard } from '@/components/rides/RideCard.jsx';
import { LeafletMap } from '@/components/maps/LeafletMap.jsx';
import { LocationAutocomplete } from '@/components/locations/LocationAutocomplete.jsx';
import { calculateDistanceKm, estimateTravelDuration } from '@/lib/geo.js';

export function RoutePlanner({ variant = 'full' }) {
  const isHero = variant === 'hero';
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { toast } = useToast();

  const initialQuery = searchParams?.get('q') || '';

  const [landmarks, setLandmarks] = useState([]);
  const [pickupQuery, setPickupQuery] = useState('');
  const [selectedPickup, setSelectedPickup] = useState(null);
  const [query, setQuery] = useState(initialQuery);
  const [resolution, setResolution] = useState(null);
  const [selectedDestination, setSelectedDestination] = useState(null);

  const [departureDate, setDepartureDate] = useState('');
  const [desiredTime, setDesiredTime] = useState('');
  const [minSeats, setMinSeats] = useState('1');
  const [maxFarePerPerson, setMaxFarePerPerson] = useState('');
  const [sortBy, setSortBy] = useState('score');
  const [page, setPage] = useState(1);

  const [rides, setRides] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(!isHero);
  const [fetchError, setFetchError] = useState('');
  const [resolving, setResolving] = useState(false);
  const [showMap, setShowMap] = useState(true);
  const [showFilters, setShowFilters] = useState(!isHero);
  const [hasSearched, setHasSearched] = useState(!isHero || Boolean(initialQuery));
  const [profileExtras, setProfileExtras] = useState({ searchHistory: [], recentRideIds: [] });

  const confirmedDestId = selectedDestination?.landmarkId || '';
  const geocodedDestName =
    !confirmedDestId &&
    selectedDestination?.name &&
    selectedDestination?.latitude !== null &&
    selectedDestination?.latitude !== undefined &&
    Number.isFinite(Number(selectedDestination.latitude)) &&
    selectedDestination?.longitude !== null &&
    selectedDestination?.longitude !== undefined &&
    Number.isFinite(Number(selectedDestination.longitude))
      ? selectedDestination.name
      : '';
  const hasDestTarget = Boolean(confirmedDestId || geocodedDestName);
  const preferredPickupId = selectedPickup?.landmarkId || selectedPickup?.id || '';

  useEffect(() => {
    apiFetch('/api/landmarks')
      .then((d) => setLandmarks(d.landmarks || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user || isHero) return;
    apiFetch('/api/users/profile')
      .then((d) => {
        if (d?.profile) {
          setProfileExtras({
            searchHistory: d.profile.searchHistory || [],
            recentRideIds: d.profile.recentRideIds || [],
          });
        }
      })
      .catch(() => {});
  }, [user, isHero]);

  const fetchAllRides = useCallback(
    async (targetPage = 1) => {
      setLoading(true);
      setFetchError('');
      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: '12',
          sortBy: sortBy === 'score' ? 'departure' : sortBy,
          minSeats,
        });
        if (departureDate) params.set('date', departureDate);
        if (preferredPickupId) params.set('pickupId', preferredPickupId);
        if (maxFarePerPerson) params.set('maxFare', maxFarePerPerson);

        const data = await apiFetch(`/api/rides?${params.toString()}`);
        setRides(data.rides || []);
        setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
      } catch (err) {
        setFetchError(err.message || 'Could not load available rides.');
        setRides([]);
      } finally {
        setLoading(false);
      }
    },
    [departureDate, maxFarePerPerson, minSeats, preferredPickupId, sortBy]
  );

  const runStage2Match = useCallback(
    async (
      {
        destinationLandmarkId,
        destinationQuery,
        destinationLatitude,
        destinationLongitude,
        destinationPlaceId,
      },
      targetPage = 1
    ) => {
      if (!destinationLandmarkId && !destinationQuery) return;
      setLoading(true);
      setFetchError('');
      try {
        const payload = {
          ...(destinationLandmarkId ? { destinationLandmarkId } : {}),
          ...(destinationQuery ? { destinationQuery } : {}),
          ...(Number.isFinite(destinationLatitude) ? { destinationLatitude } : {}),
          ...(Number.isFinite(destinationLongitude) ? { destinationLongitude } : {}),
          ...(destinationPlaceId ? { destinationPlaceId } : {}),
          ...(Number.isFinite(destinationLatitude) && Number.isFinite(destinationLongitude)
            ? {
                destinationCoordinates: {
                  latitude: destinationLatitude,
                  longitude: destinationLongitude,
                },
              }
            : {}),
          minSeats: Number(minSeats) || 1,
          sortBy,
          page: targetPage,
          limit: 12,
          ...(departureDate ? { departureDate } : {}),
          ...(desiredTime ? { desiredTime } : {}),
          ...(preferredPickupId ? { preferredPickupLandmarkId: preferredPickupId } : {}),
          ...(maxFarePerPerson ? { maxFarePerPerson: Number(maxFarePerPerson) } : {}),
        };
        const data = await apiFetch('/api/rides/match', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setRides(data.rides || []);
        setPagination(data.pagination || { page: 1, totalPages: 1, total: 0 });
      } catch (err) {
        setFetchError(err.message || 'Could not match routes.');
        setRides([]);
      } finally {
        setLoading(false);
      }
    },
    [departureDate, desiredTime, maxFarePerPerson, minSeats, preferredPickupId, sortBy]
  );

  useEffect(() => {
    if (!hasSearched) return;
    if (hasDestTarget) {
      runStage2Match(
        {
          destinationLandmarkId: confirmedDestId || undefined,
          destinationQuery: geocodedDestName || undefined,
          destinationLatitude:
            selectedDestination?.latitude !== null && selectedDestination?.latitude !== undefined
              ? Number(selectedDestination.latitude)
              : undefined,
          destinationLongitude:
            selectedDestination?.longitude !== null && selectedDestination?.longitude !== undefined
              ? Number(selectedDestination.longitude)
              : undefined,
          destinationPlaceId: selectedDestination?.placeId || undefined,
        },
        page
      );
    } else {
      fetchAllRides(page);
    }
  }, [
    hasSearched,
    hasDestTarget,
    confirmedDestId,
    geocodedDestName,
    selectedDestination?.latitude,
    selectedDestination?.longitude,
    selectedDestination?.placeId,
    page,
    runStage2Match,
    fetchAllRides,
  ]);

  async function handleStage1Resolve(e) {
    e.preventDefault();
    setHasSearched(true);
    const trimmed = query.trim();

    if (!trimmed) {
      setResolution(null);
      setSelectedDestination(null);
      setPage(1);
      fetchAllRides(1);
      return;
    }

    if (
      (confirmedDestId || geocodedDestName) &&
      query === selectedDestination?.name
    ) {
      setPage(1);
      runStage2Match(
        {
          destinationLandmarkId: confirmedDestId || undefined,
          destinationQuery: geocodedDestName || undefined,
          destinationLatitude:
            selectedDestination?.latitude != null ? Number(selectedDestination.latitude) : undefined,
          destinationLongitude:
            selectedDestination?.longitude != null ? Number(selectedDestination.longitude) : undefined,
          destinationPlaceId: selectedDestination?.placeId || undefined,
        },
        1
      );
      return;
    }

    setResolving(true);
    setFetchError('');
    try {
      const autoData = await apiFetch(
        `/api/places/autocomplete?mode=destination&q=${encodeURIComponent(trimmed)}`
      );
      const suggestions = autoData?.suggestions || [];
      setPage(1);

      if (!autoData?.isAmbiguous && suggestions.length === 1 && !suggestions[0].needsDetails) {
        await confirmCandidate(suggestions[0]);
      } else if (suggestions.length > 0) {
        setResolution({
          query: trimmed,
          needsConfirmation: true,
          isAmbiguous: Boolean(autoData?.isAmbiguous || suggestions.length > 1),
          usedAi: Boolean(autoData?.usedAi),
          executionTimeMs: 0,
          candidates: suggestions,
        });
        setSelectedDestination(null);
      } else {
        setResolution({
          query: trimmed,
          needsConfirmation: true,
          isAmbiguous: false,
          usedAi: false,
          executionTimeMs: 0,
          candidates: [],
        });
        setSelectedDestination(null);
        toast({
          title: 'Destination coordinates needed',
          message: 'Choose a real geocoded place from suggestions or click the map to pin a destination.',
          type: 'info',
        });
      }
    } catch (err) {
      setFetchError(err.message || 'Destination lookup failed.');
      toast({ title: 'Destination lookup failed', message: err.message, type: 'error' });
    } finally {
      setResolving(false);
    }
  }

  async function confirmCandidate(cand) {
    setHasSearched(true);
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
        setQuery(saved.name);
        setResolution(null);
        setPage(1);
        return;
      } catch (err) {
        toast({ title: 'Could not load place details', message: err.message, type: 'error' });
        return;
      }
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
    setQuery(cand.name);
    setResolution(null);
    setPage(1);
  }

  const handleMapPickDestination = useCallback(
    async (lat, lng) => {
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
      setQuery(coordName);
      setResolution(null);
      setHasSearched(true);
      setPage(1);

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
          setQuery(p.name);
        }
      } catch {
        // Keep coordinate pin cleanly if reverse lookup fails
      }
    },
    []
  );

  function handleSwapLocations() {
    if (selectedDestination && !selectedDestination.isCampusPickup) {
      toast({
        title: 'Approved campus pickup required',
        message: 'Pickup points must be selected from approved campus pickup locations.',
        type: 'info',
      });
      return;
    }

    const prevPickup = selectedPickup;
    const prevPickupQuery = pickupQuery;
    const prevDest = selectedDestination;
    const prevDestQuery = query;

    setSelectedPickup(prevDest);
    setPickupQuery(prevDestQuery);
    setSelectedDestination(prevPickup);
    setQuery(prevPickupQuery);
    setResolution(null);
    setPage(1);
    if (prevPickup || prevDest) {
      setHasSearched(true);
    }
  }

  function handleReset() {
    setPickupQuery('');
    setSelectedPickup(null);
    setQuery('');
    setResolution(null);
    setSelectedDestination(null);
    setDepartureDate('');
    setDesiredTime('');
    setMaxFarePerPerson('');
    setMinSeats('1');
    setPage(1);
    setFetchError('');
    if (isHero) {
      setHasSearched(false);
      setRides([]);
    }
  }

  const confirmedDestObj =
    selectedDestination || landmarks.find((l) => String(l._id) === String(confirmedDestId));
  const mapDestObj =
    confirmedDestObj &&
    Number.isFinite(Number(confirmedDestObj.latitude)) &&
    Number.isFinite(Number(confirmedDestObj.longitude))
      ? confirmedDestObj
      : null;
  const mapPickupObj =
    selectedPickup || landmarks.find((l) => String(l._id) === String(preferredPickupId)) || null;

  const plannedDistanceKm =
    mapPickupObj && mapDestObj
      ? calculateDistanceKm(
          mapPickupObj.latitude,
          mapPickupObj.longitude,
          mapDestObj.latitude,
          mapDestObj.longitude
        )
      : null;
  const plannedDuration = estimateTravelDuration(plannedDistanceKm);

  const quickDestinations = landmarks.filter((l) => l.isDestination).slice(0, 4);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className={showMap ? 'lg:col-span-5 space-y-4' : 'lg:col-span-12 space-y-4'}>
          <Card className="p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-slate-950">
                  Plan Your Route
                </h2>
                <p className="text-xs text-slate-500">
                  Pick an approved campus pickup point and search any destination.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowMap((s) => !s)}
                className="shrink-0"
              >
                <MapIcon className="h-3.5 w-3.5" />
                {showMap ? 'Hide Map' : 'Show Map'}
              </Button>
            </div>

            <form onSubmit={handleStage1Resolve} className="space-y-3">
              <div className="relative space-y-2.5">
                <LocationAutocomplete
                  mode="pickup"
                  label="Campus Pickup Point"
                  placeholder="Select approved campus pickup point..."
                  value={selectedPickup}
                  query={pickupQuery}
                  onQueryChange={setPickupQuery}
                  onSelect={(item) => {
                    setSelectedPickup(item);
                    setHasSearched(true);
                    setPage(1);
                  }}
                  onClear={() => {
                    setSelectedPickup(null);
                    setPage(1);
                  }}
                />

                <div className="flex justify-end -my-1">
                  <button
                    type="button"
                    onClick={handleSwapLocations}
                    aria-label="Swap departure and destination locations"
                    title="Swap departure and destination"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5" />
                    Swap
                  </button>
                </div>

                <LocationAutocomplete
                  mode="destination"
                  label="Destination"
                  placeholder='Airport, station, city, or alias (e.g. "CCU", "Howrah")'
                  value={selectedDestination}
                  query={query}
                  onQueryChange={setQuery}
                  onSelect={(item) => {
                    setSelectedDestination(item);
                    setResolution(null);
                    setHasSearched(true);
                    setPage(1);
                  }}
                  onClear={() => {
                    setSelectedDestination(null);
                    setResolution(null);
                    setPage(1);
                  }}
                  onResolveResult={(res) => {
                    setResolution(res);
                    setHasSearched(true);
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <Input
                  label="Date"
                  type="date"
                  value={departureDate}
                  onChange={(e) => {
                    setDepartureDate(e.target.value);
                    setPage(1);
                  }}
                />
                <Input
                  label="Time"
                  type="time"
                  value={desiredTime}
                  onChange={(e) => {
                    setDesiredTime(e.target.value);
                    setPage(1);
                  }}
                />
              </div>

              <div className="flex items-center justify-between pt-0.5">
                <button
                  type="button"
                  onClick={() => setShowFilters((f) => !f)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  {showFilters ? 'Hide advanced filters' : 'Seats, fare & sort filters'}
                </button>
                {(resolution || confirmedDestId || preferredPickupId || departureDate || desiredTime) && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Reset all
                  </button>
                )}
              </div>

              {showFilters && (
                <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 p-3 sm:grid-cols-3">
                  <Select
                    label="Seats"
                    value={minSeats}
                    onChange={(e) => {
                      setMinSeats(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="1">1+ seat</option>
                    <option value="2">2+ seats</option>
                    <option value="3">3+ seats</option>
                  </Select>
                  <Input
                    label="Max Fare (₹)"
                    type="number"
                    min="0"
                    placeholder="Any"
                    value={maxFarePerPerson}
                    onChange={(e) => {
                      setMaxFarePerPerson(e.target.value);
                      setPage(1);
                    }}
                  />
                  <Select
                    label="Sort By"
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="score">Best Match</option>
                    <option value="departure">Earliest</option>
                    <option value="fare">Lowest Fare</option>
                    <option value="seats">Most Seats</option>
                  </Select>
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <Button type="submit" loading={resolving || loading} className="flex-1" size="lg">
                  <Search className="h-4 w-4" />
                  Search Routes
                </Button>
              </div>
            </form>

            {plannedDistanceKm !== null && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 font-medium text-slate-800">
                  <Route className="h-4 w-4 text-blue-600 shrink-0" />
                  <span>
                    {mapPickupObj.name} → {confirmedDestObj.name}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-semibold text-blue-800 tabular-nums">
                  <span>{plannedDistanceKm} km</span>
                  {plannedDuration && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {plannedDuration.label} est.
                    </span>
                  )}
                </div>
              </div>
            )}
          </Card>

          {resolution && resolution.needsConfirmation && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Sparkles className="h-4 w-4 text-blue-600" />
                  {resolution.isAmbiguous
                    ? 'Ambiguous destination — confirm one:'
                    : 'Confirm intended destination:'}
                </div>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {resolution.usedAi ? 'AI + Alias' : 'Exact / Fuzzy'} • {resolution.executionTimeMs}ms
                </span>
              </div>

              {resolution.candidates.length === 0 ? (
                <p className="text-xs text-slate-600">
                  No geocoded places matched &ldquo;{resolution.query}&rdquo;. Try typing a more specific place name or click directly on the map to pick destination coordinates.
                </p>
              ) : (
                <div className="grid gap-2">
                  {resolution.candidates.map((cand, idx) => {
                    const candKey = cand.landmarkId || cand.placeId || cand.googlePlaceId || `${cand.name}-${idx}`;
                    const selected = Boolean(
                      (confirmedDestId && String(confirmedDestId) === String(cand.landmarkId)) ||
                        (selectedDestination?.placeId && selectedDestination.placeId === cand.placeId)
                    );
                    return (
                      <button
                        key={candKey}
                        type="button"
                        onClick={() => confirmCandidate(cand)}
                        className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all cursor-pointer ${
                          selected
                            ? 'border-blue-600 bg-white ring-2 ring-blue-600/15'
                            : 'border-slate-200 bg-white hover:border-blue-400'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900">{cand.name}</span>
                          {cand.confidence ? (
                            <Badge tone={selected ? 'emerald' : 'sky'}>
                              {Math.round(cand.confidence * 100)}%
                            </Badge>
                          ) : (
                            <Badge tone="emerald">Geocoded</Badge>
                          )}
                        </div>
                        {(cand.address || cand.description) && (
                          <p className="mt-0.5 text-xs text-slate-500">
                            {cand.address || cand.description}
                          </p>
                        )}
                        <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-blue-700">
                          {selected ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              Confirmed
                            </>
                          ) : (
                            'Click to confirm'
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {showMap && (
          <div className="lg:col-span-7 lg:sticky lg:top-20 space-y-2.5">
            <Card className="p-2.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1.5 pt-1">
                <span className="text-xs font-semibold text-slate-700">Interactive Route Map</span>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-blue-600" />
                    Departure
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-600" />
                    Destination
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-slate-900" />
                    Hubs
                  </span>
                </div>
              </div>
              <LeafletMap
                landmarks={landmarks}
                pickup={mapPickupObj}
                destination={mapDestObj || null}
                interactiveDestination
                onMapSelectDestination={handleMapPickDestination}
                heightClass={isHero ? 'h-72 sm:h-88 lg:h-[440px]' : 'h-72 sm:h-88 lg:h-[420px]'}
              />
            </Card>
          </div>
        )}
      </div>

      {/* Results / Empty / Loading / Error Section */}
      {!hasSearched ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 sm:p-8 text-center space-y-4">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
            <Compass className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold tracking-tight text-slate-900">
              Ready to plan your journey
            </h3>
            <p className="mx-auto max-w-lg text-sm text-slate-500">
              Type a departure and destination above to view real shared rides, travel distances,
              estimated durations, and transparent compatibility scores.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {quickDestinations.map((dest) => (
              <button
                key={dest._id}
                type="button"
                onClick={() => {
                  setQuery(dest.name);
                  setSelectedDestination({
                    id: String(dest._id),
                    name: dest.name,
                    address: dest.address || dest.description || '',
                    latitude: dest.latitude,
                    longitude: dest.longitude,
                  });
                  setHasSearched(true);
                  setPage(1);
                }}
                className="rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
              >
                Routes to {dest.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setHasSearched(true);
                fetchAllRides(1);
              }}
              className="rounded-full border border-slate-900 bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 cursor-pointer"
            >
              Browse all upcoming rides
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
            <span>
              {loading ? (
                'Searching compatible routes...'
              ) : (
                <>
                  Showing <strong className="text-slate-900">{rides.length}</strong> of{' '}
                  <strong className="text-slate-900">{pagination.total}</strong> compatible routes
                  {confirmedDestObj ? ` to ${confirmedDestObj.name}` : ''}
                </>
              )}
            </span>
            {isHero && (
              <Link
                href="/rides/search"
                className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline"
              >
                Open full route planner →
              </Link>
            )}
          </div>

          {fetchError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>{fetchError}</span>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  confirmedDestId ? runStage2Match(confirmedDestId, page) : fetchAllRides(page)
                }
              >
                Retry
              </Button>
            </div>
          ) : loading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <RideCardSkeleton />
              <RideCardSkeleton />
              <RideCardSkeleton />
            </div>
          ) : rides.length === 0 ? (
            <EmptyState
              icon={Compass}
              title="No matching routes found"
              description="Try clearing your date/time filters, picking a nearby location, or publishing a new ride for others to join."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button variant="outline" onClick={handleReset}>
                    Clear filters
                  </Button>
                  <Link
                    href="/rides/new"
                    className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                  >
                    Publish a Ride
                  </Link>
                </div>
              }
            />
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {rides.map((ride) => (
                <RideCard key={ride.id || ride._id} ride={ride} />
              ))}
            </div>
          )}

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-xs font-medium text-slate-600 tabular-nums">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </div>
      )}

      {!isHero &&
        user &&
        (profileExtras.searchHistory.length > 0 || profileExtras.recentRideIds.length > 0) && (
          <div className="grid gap-4 md:grid-cols-2 pt-2">
            {profileExtras.searchHistory.length > 0 && (
              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <History className="h-4 w-4 text-slate-500" />
                    Recent Searches
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2 py-3">
                  {profileExtras.searchHistory.map((h, i) => (
                    <button
                      key={`${h.query}-${i}`}
                      type="button"
                      onClick={() => {
                        setQuery(h.query);
                        setHasSearched(true);
                        if (h.landmarkId) {
                          const found = landmarks.find(
                            (l) => String(l._id) === String(h.landmarkId)
                          );
                          setSelectedDestination(
                            found
                              ? {
                                  id: String(found._id),
                                  name: found.name,
                                  address: found.address || found.description || '',
                                  latitude: found.latitude,
                                  longitude: found.longitude,
                                }
                              : { id: String(h.landmarkId), name: h.query }
                          );
                        }
                      }}
                      className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
                    >
                      {h.query}
                    </button>
                  ))}
                </CardContent>
              </Card>
            )}

            {profileExtras.recentRideIds.length > 0 && (
              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm">Recently Viewed Routes</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 py-3">
                  {profileExtras.recentRideIds.slice(0, 4).map((r) => (
                    <Link
                      key={r._id}
                      href={`/rides/${r._id}`}
                      className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs transition-colors hover:bg-slate-50"
                    >
                      <span className="font-medium text-slate-800 truncate">
                        {r.pickupLandmarkId?.name || 'Departure'} →{' '}
                        {r.destinationLandmarkId?.name || 'Destination'}
                      </span>
                      <span className="text-slate-500 shrink-0 ml-2 tabular-nums">
                        {r.departureDate} {r.departureTime}
                      </span>
                    </Link>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        )}
    </div>
  );
}
